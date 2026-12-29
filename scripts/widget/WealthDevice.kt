package app.wealthos.tracker

import android.app.*
import android.content.*
import android.net.Uri
import android.os.*
import android.speech.*
import androidx.core.app.NotificationCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONArray
import org.json.JSONObject

class WealthPackage : ReactPackage {
  override fun createNativeModules(c: ReactApplicationContext) = listOf<NativeModule>(WealthDevice(c), WealthUpdater(c))
  override fun createViewManagers(c: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

private const val CHANNEL = "wealth-reminders"
private fun Context.storage() = getSharedPreferences("local-alerts", Context.MODE_PRIVATE)
private fun Context.array(key:String) = JSONArray(storage().getString(key,"[]") ?: "[]")
private fun JSONArray.rows() = (0 until length()).map { getJSONObject(it) }
private fun Context.alarms() = getSystemService(AlarmManager::class.java)
private fun Context.notifications() = getSystemService(NotificationManager::class.java)
private fun Context.precise() = Build.VERSION.SDK_INT < 31 || alarms().canScheduleExactAlarms()

// Only the earliest wake-up is armed. The rest of the queue survives process death and reboot.
private object Delivery {
  private fun arm(c:Context, queue:List<JSONObject>) {
    val op=PendingIntent.getBroadcast(c,0,Intent(c, WealthAlarm::class.java),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    if (queue.isEmpty()) { c.alarms().cancel(op); return }
    val at=queue.first().getLong("at")
    if(c.precise()) try {
      c.alarms().setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,op)
      return
    } catch (_:SecurityException) { /* permission changed */ }
    c.alarms().setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,op)
  }

  private fun tap(c:Context,row:JSONObject,action:String):PendingIntent {
    val dismiss=action=="Dismissed"
    val intent=Intent(c,if(dismiss) WealthAlarm::class.java else WealthTap::class.java)
      .setData(Uri.Builder().scheme("wealth-action").authority("local").appendPath(row.getString("key")).appendPath(action).build())
      .putExtra("item",row.toString()).putExtra("choice",action)
    val flags=PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    return if(dismiss) PendingIntent.getBroadcast(c,0,intent,flags) else PendingIntent.getActivity(c,0,intent,flags)
  }

  private fun post(c:Context,row:JSONObject):String {
    val manager=c.notifications()
    if(!manager.areNotificationsEnabled() || (Build.VERSION.SDK_INT>=26 && manager.getNotificationChannel(CHANNEL)?.importance==0))return "Blocked"
    val builder=NotificationCompat.Builder(c,CHANNEL).setSmallIcon(R.drawable.wealth_bell)
      .setContentTitle(row.getString("title")).setContentText(row.getString("body"))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setAutoCancel(true)
      .setContentIntent(tap(c,row,"open")).setDeleteIntent(tap(c,row,"Dismissed"))
    row.getJSONArray("buttons").rows().forEach { b ->
      builder.addAction(0,b.getString("label"),tap(c,row,b.getString("action")))
    }
    return try {
      manager.notify(row.getString("group"),23,builder.build())
      "Sent"
    } catch (_:SecurityException) { "Blocked" }
  }

  @Synchronized fun sync(c:Context, replacement:String?=null, clear:Boolean=false, active:String?=null, privacy:Boolean?=null) {
    val prefs=c.storage()
    if(clear || (privacy==true && !prefs.getBoolean("privacy",false))) {
      c.array("history").rows().forEach { c.notifications().cancel(it.getString("group"),23) }
      val widgetTap=prefs.getString("tap",null)?.takeIf { JSONObject(it).optString("choice")=="widget" && privacy!=true }
      prefs.edit().clear().putString("tap",widgetTap).commit()
    }
    if(privacy!=null)prefs.edit().putBoolean("privacy",privacy).apply()
    val now=System.currentTimeMillis()
    val history=c.array("history").rows().toMutableList()
    val seen=history.map { it.getString("key") }.toMutableSet()
    val old=c.array("queue").rows()
    val groups=active?.let { JSONArray(it) }?.let { a -> (0 until a.length()).map { a.getString(it) }.toSet() }
    val next=(replacement?.let { JSONArray(it).rows() } ?: old).filter { it.getLong("at")>now && it.getString("key") !in seen }
    if(groups!=null) {
      history.filter { it.getString("group") !in groups }.forEach { c.notifications().cancel(it.getString("group"),23) }
    }
    val due=if(replacement==null)old else old+JSONArray(replacement).rows()
    for (item in due) {
      val delay=now-item.getLong("at")
      if(delay<0 || !seen.add(item.getString("key")))continue
      val group=item.getString("group")
      val result=when {
        groups!=null && group !in groups -> "Missed"
        delay>15*60000L -> "Missed"
        else -> post(c,item)
      }
      history.add(item.put("status",result))
    }
    prefs.edit().putString("history",JSONArray(history.takeLast(100)).toString())
      .putString("queue",JSONArray(next).toString()).commit()
    arm(c,next)
  }

  @Synchronized fun handle(c:Context,i:Intent) {
    val action=i.getStringExtra("choice") ?: return
    val item=JSONObject(i.getStringExtra("item") ?: return)
    val editor=c.storage().edit()
    if(action!="widget") {
      val history=c.array("history").rows()
      val record=history.find { it.getString("key")==item.getString("key") } ?: return
      if(record.optString("status")!="Sent")return
      record.put("status",if(action=="Dismissed") action else "Opened")
      editor.putString("history",JSONArray(history).toString())
      c.notifications().cancel(item.getString("group"),23)
    }
    if(action!="Dismissed") editor.putString("tap",item.put("choice",action).toString())
    editor.commit()
  }
}

class WealthAlarm:BroadcastReceiver() {
  override fun onReceive(c:Context,i:Intent) {
    if (i.action == Intent.ACTION_MY_PACKAGE_REPLACED) java.io.File(c.cacheDir, "updates/wealth.apk").delete()
    if(i.hasExtra("choice")) Delivery.handle(c,i) else Delivery.sync(c)
  }
}

// Non-exported activity. Only our immutable PendingIntents can enqueue an action.
class WealthTap:Activity() {
  override fun onCreate(state:Bundle?) {
    super.onCreate(state)
    if(state==null) {
      Delivery.handle(this,intent)
      startActivity(Intent(this,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
    }
    finish()
  }
}

class WealthDevice(private val c:ReactApplicationContext):ReactContextBaseJavaModule(c) {
  override fun getName()="WealthDevice"
  @ReactMethod fun sync(queue:String,clear:Boolean,active:String,privacy:Boolean,p:Promise) {
    try {
      if(Build.VERSION.SDK_INT>=26) c.notifications().createNotificationChannel(NotificationChannel(CHANNEL,"Programme reminders",NotificationManager.IMPORTANCE_DEFAULT))
      Delivery.sync(c,queue,clear,active,privacy)
      p.resolve(null)
    }catch(e:Exception){p.reject("schedule",e)}
  }
  @ReactMethod fun consume(p:Promise) = synchronized(Delivery) {
    val value=c.storage().getString("tap",null)
    if(value!=null)c.storage().edit().remove("tap").commit()
    p.resolve(value)
  }
  @ReactMethod fun health(p:Promise) {
    val power=c.getSystemService(PowerManager::class.java)
    val restricted=Build.VERSION.SDK_INT>=28 && c.getSystemService(ActivityManager::class.java).isBackgroundRestricted
    val muted=Build.VERSION.SDK_INT>=26 && c.notifications().getNotificationChannel(CHANNEL)?.importance==0
    p.resolve(JSONObject().put("history",c.array("history")).put("count",c.array("queue").length())
      .put("exact",c.precise()).put("restricted",restricted).put("muted",muted)
      .put("optimized",!power.isIgnoringBatteryOptimizations(c.packageName)).toString())
  }
  @ReactMethod fun refreshWidget() { TodayWidget.refresh(c) }
  @ReactMethod fun dictate(p:Promise) {
    UiThreadUtil.runOnUiThread {
      if(Build.VERSION.SDK_INT<31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(c)){
        p.reject("unavailable","Offline voice input needs Android 12 and an installed speech model.");return@runOnUiThread
      }
      try {
        val speech=SpeechRecognizer.createOnDeviceSpeechRecognizer(c)
        speech.setRecognitionListener(object:RecognitionListener{
          override fun onResults(b:Bundle?) {
            val text=b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
            speech.destroy()
            if(text.isNullOrBlank())p.reject("empty","No speech detected. Try again.") else p.resolve(text)
          }
          override fun onError(code:Int){speech.destroy();p.reject("speech","Could not hear you. Check the offline language pack or type instead.")}
          override fun onReadyForSpeech(b:Bundle?) {}
          override fun onBeginningOfSpeech() {}
          override fun onRmsChanged(v:Float) {}
          override fun onBufferReceived(v:ByteArray?) {}
          override fun onEndOfSpeech() {}
          override fun onPartialResults(b:Bundle?) {}
          override fun onEvent(i:Int,b:Bundle?) {}
        })
        speech.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true))
      }catch(e:Exception){p.reject("speech",e)}
    }
  }
}
