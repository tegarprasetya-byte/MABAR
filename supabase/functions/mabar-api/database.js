// Adapter for trusted, application-owned SQL strings only. User values are bound parameters.
export function bindQuery(source,params=[]) {
  let i=0, quote='', output='', values=[];
  for(let pos=0;pos<source.length;pos++){
    const ch=source[pos];
    if(quote){
      output+=ch;
      if(ch===quote){
        if(source[pos+1]===quote){ output+=source[++pos]; }
        else quote='';
      }
      continue;
    }
    if(ch==="'"||ch==='"'){quote=ch;output+=ch;continue;}
    if(ch!=='?'){output+=ch;continue;}
    if(i>=params.length)throw Error('Missing SQL bind value');
    const value=params[i++];
    if(Array.isArray(value)){
      if(!/\bIN\s*\(\s*$/i.test(output))throw Error('Unexpected array parameter');
      output+=value.length?value.map(v=>{values.push(v);return '$'+values.length}).join(','):'NULL';
    }else{
      if(value===undefined)throw Error('Undefined SQL bind value');
      if(value!==null && typeof value==='object' && !(value instanceof Date))throw Object.assign(Error('Nilai input tidak valid.'),{status:400});
      values.push(value);
      output+='$'+values.length;
    }
  }
  if(i!==params.length)throw Error('Unused SQL bind value');
  return {text:output,values};
}
export function makeDb(tx){
  let nextSavepoint=0;
  async function query(source,params=[]){
    const {text,values}=bindQuery(source,params);
    const rows=await tx.unsafe(text,values);
    if(/^\s*(SELECT|WITH)\b/i.test(text)||/\bRETURNING\b/i.test(text))return [Array.from(rows)];
    return [{affectedRows:rows.count||0}];
  }
  return {query,pool:{async getConnection(){
    const name='mabar_sp_'+(++nextSavepoint);
    let active=false;
    return {query,
      async beginTransaction(){await tx.unsafe('SAVEPOINT '+name);active=true},
      async commit(){if(active){await tx.unsafe('RELEASE SAVEPOINT '+name);active=false}},
      async rollback(){if(active){await tx.unsafe('ROLLBACK TO SAVEPOINT '+name);await tx.unsafe('RELEASE SAVEPOINT '+name);active=false}},
      release(){}
    };
  }}};
}
