package app.wealthos.tracker;
import android.app.PendingIntent;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
import java.io.*;
import java.util.TimeZone;
import java.text.SimpleDateFormat;
import java.util.Locale;

public final class TodayWidget extends AppWidgetProvider {
    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
        if (ids.length > 0) new TodayWidget().onUpdate(context, manager, ids);
    }
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        RemoteViews view = new RemoteViews(context.getPackageName(), R.layout.wealth_today);
        String message = "Open WealthOS to refresh or enable the widget";
        view.setViewVisibility(R.id.widget_done,android.view.View.GONE);
        try (BufferedReader input = new BufferedReader(new InputStreamReader(context.openFileInput("wealth-widget.txt"),"UTF-8"))) {
            String zone = input.readLine();
            if (zone != null) {
                SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
                fmt.setTimeZone(TimeZone.getTimeZone(zone));
                if (fmt.format(new java.util.Date()).equals(input.readLine())) {
                    message = input.readLine();
                    String task = input.readLine();
                    if (task != null) {
                        org.json.JSONObject item = new org.json.JSONObject(task);
                        Intent intent = new Intent(context,WealthTap.class).putExtra("choice","widget").putExtra("item",task);
                        view.setViewVisibility(R.id.widget_done,android.view.View.VISIBLE);
                        view.setTextViewText(R.id.widget_done,"✓ Done   ·   "+item.getString("title"));
                        view.setOnClickPendingIntent(R.id.widget_done,PendingIntent.getActivity(context,23,intent,
                            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
                    }
                }
            }
        } catch (IOException | org.json.JSONException ignored) {}
        view.setTextViewText(R.id.widget_body, message);
        Intent open = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (open != null) view.setOnClickPendingIntent(R.id.widget_root, PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(ids, view);
    }
}
