import {createContext,useContext,useState,type ReactNode} from 'react';
import {Languages,X} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {freePortalDictionary} from '@/lib/free-portal-language';
import {studyLanguages,languageLabels,isStudyLanguage,languageDirection,languageCodes,type StudyLanguage} from '@/lib/study-languages';

type LanguageState={t:(value:string)=>string;language:StudyLanguage;selected:StudyLanguage;select:(value:StudyLanguage)=>void;apply:()=>Promise<void>;busy:boolean;message:string;dismiss:()=>void};
const LanguageContext=createContext<LanguageState>({t:value=>value,language:'English',selected:'English',select:()=>{},apply:async()=>{},busy:false,message:'',dismiss:()=>{}});
export const usePortalLanguage=()=>useContext(LanguageContext);

/** Holds the portal language for the sign-in page and the portal. Bundled labels apply only when the student presses Apply (no AI, no network). */
export function PortalLanguageProvider({children}:{children:ReactNode}){
  const [language,setLanguage]=useState<StudyLanguage>('English');
  const [selected,setSelected]=useState<StudyLanguage>('English');
  const [cache,setCache]=useState<Record<string,Record<string,string>>>({English:{}});
  const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  const t=(value:string)=>cache[language]?.[value]??value;
  async function apply(){setBusy(true);setMessage('');try{if(!cache[selected]){const dictionary=freePortalDictionary(selected);setCache(prev=>({...prev,[selected]:dictionary}));}setLanguage(selected);if(selected!=='English')setMessage('Free language labels are applied where available. Other labels and manual excerpts remain in their original language.');}catch(error){setMessage(error instanceof Error?error.message:'Translation unavailable.');}finally{setBusy(false);}}
  return <LanguageContext.Provider value={{t,language,selected,select:setSelected,apply,busy,message,dismiss:()=>setMessage('')}}><div lang={languageCodes[language]} dir={languageDirection(language)}>{children}</div></LanguageContext.Provider>;
}

/** Compact language picker for the portal header. */
export function PortalLanguagePicker(){
  const {t,language,selected,select,apply,busy}=usePortalLanguage();
  return <div className="flex items-center gap-2">
    <Languages size={18} aria-hidden className="text-muted-foreground"/>
    <select aria-label="Portal language" disabled={busy} value={selected} onChange={e=>{if(isStudyLanguage(e.target.value))select(e.target.value);}} className="h-9 max-w-36 rounded-md border border-input bg-card px-2 text-sm">{studyLanguages.map(v=><option value={v} key={v}>{languageLabels[v]}</option>)}</select>
    {language!==selected&&<Button aria-label="Apply language" size="sm" variant="outline" disabled={busy} onClick={()=>void apply()}>{t(busy?'Translating…':'Apply')}</Button>}
  </div>;
}

/** Shows the result of applying a language, under the header. */
export function PortalLanguageNotice(){
  const {message,dismiss}=usePortalLanguage();
  if(!message)return null;
  return <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-primary/30 bg-accent px-4 py-3 text-sm text-accent-foreground"><p>{message}</p><button type="button" aria-label="Dismiss" onClick={dismiss} className="rounded p-0.5 hover:bg-primary/10"><X size={16}/></button></div>;
}
