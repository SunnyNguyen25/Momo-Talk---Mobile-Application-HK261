import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { getMe, type Language, type Profile } from '@/services/api';
import { supabase } from '@/services/supabase';
type GridSize = 3 | 4 | 6;
type AppRole = 'Parent' | 'Child';
type Ui = { gridSize: GridSize; setGridSize: (size: GridSize) => void; name: string; setName: (name: string) => void; role: AppRole; setRole: (role: AppRole) => void; email: string; avatarUrl: string | null; setAvatarUrl: (url: string | null) => void; language: Language; setLanguage: (language: Language) => void };
const Context = createContext<Ui | undefined>(undefined);
export function UiProvider({ children }: PropsWithChildren) {
  const [gridSize,setGridSize]=useState<GridSize>(4); const [name,setName]=useState(''); const [role,setRole]=useState<AppRole>('Parent');
  const [email,setEmail]=useState(''); const [avatarUrl,setAvatarUrl]=useState<string|null>(null); const [language,setLanguage]=useState<Language>('vi');
  useEffect(()=>{
    const apply=(me:Profile)=>{setName(me.full_name??'');setEmail(me.email??'');setAvatarUrl(me.avatar_url);setLanguage(me.language);setGridSize(me.grid_columns);};
    const { data:{subscription} }=supabase.auth.onAuthStateChange((event,session)=>{
      if(session&&(event==='SIGNED_IN'||event==='INITIAL_SESSION')) setTimeout(()=>{getMe().then(apply).catch(()=>undefined);},0); // load the profile once a session exists
      if(event==='SIGNED_OUT'){setName('');setEmail('');setAvatarUrl(null);setLanguage('vi');setGridSize(4);setRole('Parent');}
    });
    return ()=>subscription.unsubscribe();
  },[]);
  return <Context.Provider value={{gridSize,setGridSize,name,setName,role,setRole,email,avatarUrl,setAvatarUrl,language,setLanguage}}>{children}</Context.Provider>;
}
export function useUi(){const value=useContext(Context);if(!value)throw new Error('useUi must be used inside UiProvider');return value;}
