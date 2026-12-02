import { createContext, useContext, useState, type PropsWithChildren } from 'react';
type GridSize = 2 | 3 | 4;
type AppRole = 'Parent' | 'Child';
type Ui = { gridSize: GridSize; setGridSize: (size: GridSize) => void; name: string; setName: (name: string) => void; role: AppRole; setRole: (role: AppRole) => void };
const Context = createContext<Ui | undefined>(undefined);
export function UiProvider({ children }: PropsWithChildren) { const [gridSize,setGridSize]=useState<GridSize>(4); const [name,setName]=useState('Anh Nguyen'); const [role,setRole]=useState<AppRole>('Parent'); return <Context.Provider value={{gridSize,setGridSize,name,setName,role,setRole}}>{children}</Context.Provider>; }
export function useUi(){const value=useContext(Context);if(!value)throw new Error('useUi must be used inside UiProvider');return value;}
