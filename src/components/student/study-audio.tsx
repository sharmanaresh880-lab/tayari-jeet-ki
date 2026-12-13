import {useEffect,useRef,useState} from 'react';
import {Mic,MicOff,Volume2,Square} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {usePortalLanguage} from './portal-language';
import {languageCodes} from '@/lib/study-languages';
type RecognitionEvent={resultIndex:number;results:{length:number;[index:number]:{isFinal:boolean;[index:number]:{transcript:string}|undefined}|undefined}};
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((event:RecognitionEvent)=>void)|null;onerror:((event:{error:string})=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
type RecognitionWindow=Window&{SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
export function MicrophoneInput({onTranscript,disabled=false}:{onTranscript:(text:string)=>void;disabled?:boolean}){
  const {language,t}=usePortalLanguage();const [listening,setListening]=useState(false);const [message,setMessage]=useState('');
  const recognition=useRef<Recognition|null>(null);const callback=useRef(onTranscript);callback.current=onTranscript;
  useEffect(()=>()=>{const current=recognition.current;if(current){current.onend=null;current.onresult=null;current.onerror=null;current.abort();}},[]);
  function start(){
    const win=window as RecognitionWindow;const Constructor=win.SpeechRecognition??win.webkitSpeechRecognition;
    if(!Constructor){setMessage('Voice input is unavailable in this browser. You can type or use your device keyboard microphone.');return;}
    const input=new Constructor();recognition.current=input;input.lang=languageCodes[language];input.continuous=false;input.interimResults=true;
    input.onresult=event=>{let interim='';for(let i=event.resultIndex;i<event.results.length;i++){const result=event.results[i];const transcript=result?.[0]?.transcript??'';if(result?.isFinal)callback.current(transcript);else interim+=transcript;}setMessage(interim||'Voice input added. Review it before saving or submitting.');};
    input.onerror=event=>{setListening(false);setMessage(event.error==='not-allowed'?'Microphone permission was denied. Allow it in browser settings or type your answer.':event.error==='no-speech'?'No speech was detected. You can try again or type.':'Voice input could not be completed. You can type instead.');};
    input.onend=()=>setListening(false);
    try{setListening(true);setMessage('Listening…');input.start();}catch{setListening(false);setMessage('Unable to start the microphone. You can type instead.');}
  }
  return <div className="space-y-2"><Button type="button" variant="outline" disabled={disabled&&!listening} aria-pressed={listening} onClick={()=>{if(listening){recognition.current?.stop();setListening(false);}else start();}}>{listening?<MicOff/>:<Mic/>}{t(listening?'Stop microphone':'Use microphone')}</Button><p className="text-xs text-muted-foreground">{t('Voice input uses your browser’s speech service.')}</p><p role="status" aria-live="polite" className="text-sm text-muted-foreground">{t(message)}</p></div>;
}
export function ReadAloud({text,languageCode,label='Read aloud'}:{text:string;languageCode?:string;label?:string}){
  const {language,t}=usePortalLanguage();const [speaking,setSpeaking]=useState(false);const [message,setMessage]=useState('');const [rate,setRate]=useState('1');
  const active=useRef(false);
  useEffect(()=>()=>{if(active.current && 'speechSynthesis' in window)window.speechSynthesis.cancel();active.current=false;},[text]);
  function read(){
    if(!('speechSynthesis' in window)){setMessage('Read-aloud is unavailable in this browser. All content remains visible as text.');return;}
    const code=languageCode??languageCodes[language];const voices=window.speechSynthesis.getVoices();
    const voice=voices.find(v=>v.lang.split('-')[0]===code);
    if(voices.length && !voice){setMessage('No voice is installed for this language. Install a device voice or read the visible text.');return;}
    window.speechSynthesis.cancel();active.current=true;setSpeaking(true);setMessage('Reading aloud…');
    const parts=text.match(/[\s\S]{1,350}/g)??[text];let index=0;
    function next(){const part=parts[index];if(!part||!active.current){active.current=false;setSpeaking(false);setMessage('Finished reading.');return;}const utterance=new SpeechSynthesisUtterance(part);utterance.lang=code;utterance.rate=Number(rate);if(voice)utterance.voice=voice;utterance.onend=()=>{index++;next();};utterance.onerror=()=>{active.current=false;setSpeaking(false);setMessage('Audio could not be played. All content remains visible as text.');};window.speechSynthesis.speak(utterance);}
    next();
  }
  return <div className="space-y-2"><div className="flex flex-wrap items-center gap-2"><Button type="button" variant="outline" onClick={()=>{if(speaking){active.current=false;window.speechSynthesis.cancel();setSpeaking(false);setMessage('Reading stopped.');}else read();}}>{speaking?<Square/>:<Volume2/>}{t(speaking?'Stop reading':label)}</Button><label className="flex items-center gap-2 text-sm">{t('Reading speed')}<select aria-label="Reading speed" value={rate} disabled={speaking} onChange={e=>setRate(e.target.value)} className="rounded-md border border-input bg-card p-2">{['0.75','1','1.25'].map(v=><option key={v} value={v}>{v}×</option>)}</select></label></div><p role="status" aria-live="polite" className="text-sm text-muted-foreground">{t(message)}</p></div>;
}