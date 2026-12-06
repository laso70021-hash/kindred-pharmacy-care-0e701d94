import type { EntryRow } from './entry-model';
import type { ImportEvidence } from './inventory-import';

/** Optional AI completion has a total time budget; late responses never mutate the preview. */
export async function completeInventoryCategories(
  rows: EntryRow[],
  categories: string[],
  lookup: (row: EntryRow) => Promise<{ category: {name:string} | null; error?: string | null }>,
  options: { budgetMs?: number; active?: () => boolean; progress?: (message:string) => void } = {},
) {
  const next=rows.map(row=>({...row})), evidence:ImportEvidence[]=[], warnings:string[]=[];
  const groups=new Map<string,number[]>();
  next.forEach((row,index)=>{
    if(!row['name']?.trim()||categories.includes(row['category_name']??''))return;
    const key=JSON.stringify(['name','generic_name','brand_name','dosage_form','strength','category_name'].map(field=>row[field]??''));
    groups.set(key,[...(groups.get(key)??[]),index]);
  });
  const jobs=[...groups.values()];
  if(!jobs.length||!categories.length)return {rows:next,evidence,warnings};
  let cursor=0,completed=0,closed=false,unavailable=false;
  const active=()=>!closed&&(options.active?.()??true);
  const worker=async()=>{
    while(active()&&!unavailable&&cursor<jobs.length){
      const indexes=jobs[cursor++]!, row=next[indexes[0]!]!;
      try {
        const result=await lookup({...row});
        if(!active())return;
        if(result.error){warnings.push(result.error);unavailable=true;}
        const category=result.category?.name;
        if(category&&categories.includes(category))for(const index of indexes){
          const original=next[index]!['category_name']??'';
          next[index]!['category_name']=category;
          evidence.push({row:index+2,field:'category_name',original,value:category,source:'AI selected an authorized category; verify before import'});
        }
      }catch{
        if(!active())return;
        unavailable=true;warnings.push('AI category lookup unavailable. The extracted datasheet is ready for review.');
      }
      completed++;
      if(active())options.progress?.(`Checking categories: ${completed} of ${jobs.length}. Extracted rows are visible below.`);
    }
  };
  let timer:ReturnType<typeof setTimeout>|undefined;
  const deadline=new Promise<void>(resolve=>{timer=setTimeout(resolve,options.budgetMs??15000);});
  try{
    options.progress?.(`Checking categories: 0 of ${jobs.length}. Extracted rows are visible below.`);
    await Promise.race([Promise.all([worker(),worker()]),deadline]);
  }finally{closed=true;if(timer)clearTimeout(timer);}
  if(completed<jobs.length)warnings.push('Some category checks did not finish. Review the datasheet or retry AI Fix & Autofill; no inventory was imported.');
  return {rows:next.map(row=>({...row})),evidence:[...evidence],warnings:[...new Set(warnings)]};
}
