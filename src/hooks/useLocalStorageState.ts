import {useEffect,useState} from "react";

export function useLocalStorageState<T>(key:string,initialValue:()=>T){
 const [value,setValue]=useState<T>(()=>initialValue());
 const [error,setError]=useState("");
 useEffect(()=>{
  try{
   window.localStorage.setItem(key,JSON.stringify(value));
   setError("");
  }catch{
   setError("Your changes could not be saved in this browser. Export a backup before closing this page.");
  }
 },[key,value]);
 return [value,setValue,error] as const;
}
