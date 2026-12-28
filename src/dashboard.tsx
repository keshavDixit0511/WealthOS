import { Pressable, View } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import { LinearGradient as Fill } from 'expo-linear-gradient';
import { addDays, labelDate, weekday, type Pillar } from './domain';
import { Txt, fonts, useTheme, type IconName } from './ui';

export const symbols: Record<Pillar, IconName> = {career:'laptop-outline',fitness:'barbell-outline',finance:'wallet-outline',business:'rocket-outline',discipline:'book-outline'};
export function Switch({options,value,select}:{options:string[];value:string;select:(v:string)=>void}) {
  const {c}=useTheme();
  return <View style={{flexDirection:'row',backgroundColor:c.muted,borderRadius:10}}>
    {options.map(option=><Pressable key={option} accessibilityRole="button" accessibilityState={{selected:value===option}}
      onPress={()=>select(option)} style={{flex:1,alignItems:'center',justifyContent:'center',minHeight:44,borderRadius:10,backgroundColor:value===option?c.gold:'transparent'}}>
      <Txt color={value===option?c.ink:c.text} style={{fontFamily:value===option?fonts.bold:fonts.medium,fontSize:15}}>{option}</Txt>
    </Pressable>)}
  </View>;
}
export function Calendar({day,selected=day,select,month=false,marked,min,max}:{day:string;selected?:string;select:(d:string)=>void;month?:boolean;marked?:Set<string>;min?:string;max?:string}) {
  const {c}=useTheme();
  const first=month?day.slice(0,7)+'-01':day;
  const offset=(weekday(first)+6)%7;
  const last=new Date(first+'T00:00:00Z');
  last.setUTCMonth(last.getUTCMonth()+1,0);
  const weeks=month?Math.ceil((offset+last.getUTCDate())/7):1;
  return <View style={{flexDirection:'row',borderBottomWidth:1,borderColor:c.line,paddingVertical:10}}>
    {Array.from({length:7},(_,i)=><View key={i} style={{flex:1,alignItems:'center',gap:4}}>
      <Txt variant="small">{'MTWTFSS'[i]}</Txt>
      {Array.from({length:weeks},(_,j)=>{
        const d=addDays(first,i+j*7-offset);
        if(d[0]==='-'||d[0]==='+')return <View key={j} style={{height:40}}/>;
        const outside=!!((min&&d<min)||(max&&d>max));
        return <Pressable disabled={outside} key={d} accessibilityRole="button" accessibilityLabel={labelDate(d)} accessibilityState={{selected:selected===d}} onPress={()=>select(d)}
          style={{width:'100%',maxWidth:48,height:40,borderRadius:11,backgroundColor:d===selected?c.gold:'transparent',alignItems:'center',justifyContent:'center',opacity:outside?0.25:month&&d.slice(0,7)!==day.slice(0,7)?0.45:1}}>
          <Txt color={d===selected?c.ink:c.text}>{Number(d.slice(-2))}</Txt>
          {marked?.has(d)&&<View style={{position:'absolute',bottom:3,width:5,height:5,borderRadius:3,backgroundColor:d===selected?c.ink:c.gold}}/>}
        </Pressable>;
      })}
    </View>)}
  </View>;
}
export function Emerald({children,values}:{children:React.ReactNode;values?:number[]}) {
  const max=Math.max(...(values??[0])), min=Math.min(...(values??[0]));
  const y=(v:number)=>max===min?46:82-72*(v-min)/(max-min);
  const path=values?.map((v,i)=>(i?'L':'M')+(i*340/(values.length-1))+' '+y(v)).join(' ');
  return <Fill colors={['#03492B','#052D20']} style={{borderRadius:16,overflow:'hidden',padding:18,paddingBottom:values?99:30}}>
    <View pointerEvents="none" style={{position:'absolute',left:0,right:0,bottom:0}}>
      <Svg width="100%" height={values?100:60} viewBox="0 0 340 100" preserveAspectRatio="none">
        {values&&path?<><Defs><LinearGradient id="goldfill" x1="0" x2="0" y1="0" y2="1"><Stop offset="0" stopColor="#FEC94A" stopOpacity={0.45}/><Stop offset="1" stopColor="#FEC94A" stopOpacity={0}/></LinearGradient></Defs>
          <Path d={path+' L340 100 L0 100Z'} fill="url(#goldfill)"/><Path d={path} fill="none" stroke="#FFD164" strokeWidth={2.5}/>
          <Circle cx={336} cy={y(values[values.length-1])} r={4} fill="#FFD164"/></>:
          [0,1,2,3].map(i=><Path key={i} d={'M-10 '+(65+i*14)+' C55 135 82 5 158 '+(65+i*10)+' S272 125 350 '+(i*16)} stroke="#FFCF53" opacity={i===1?1:0.4} strokeWidth={1.2} fill="none"/>)}
      </Svg>
    </View>{children}
  </Fill>;
}
