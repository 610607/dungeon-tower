// No knowledge of entities, DOM or input device. Predicates are a conjunction
// of named facts. Missing facts are errors, including negated predicates.
function compileDecisions(tables,stage){
  const programs=new Map();
  for(const [name,rows] of Object.entries(tables)){
    if(rows.at(-1)?.[0]!=="*"||rows.slice(0,-1).some(([test])=>test==="*"))
      throw Error("Missing or misplaced fallback "+name);
    programs.set(name,rows.map(([test,result])=>({
      terms:test==="*"?[]:test.split(" ").map(t=>[t.replace(/^!/,""),!t.startsWith("!")]),result
    })));
  }
  if(stage?.active)return stage.policy(programs);
  return (name,facts)=>{
    const program=programs.get(name);
    if(!program)throw Error("Unknown decision "+name);
    return program.find(row=>row.terms.every(([key,expected])=>{
      if(!Object.hasOwn(facts,key))throw Error(name+" missing "+key);
      return !!facts[key]===expected;
    })).result;
  };
}

// Modal authorization is scoped to its original callback. Replayed DOM
// events, nested requests and unrelated commands cannot use a pending ticket.
function createTransactionGate({machine,dispatch,ask,cancel,settled}){
  let pending=null;
  function run(fn,decision){
    if(!machine.send("submit"))return null;
    let event="fail";
    try{
      const value=fn();
      if(value!==false&&value!==null&&value?.ok!==false)event="finish";
      return value;
    }finally{
      dispatch([machine,event],[machine,"ack"]);
      settled?.(event);
      decision?.(event==="finish");
    }
  }
  function write(fn){
    if(pending||machine.state!=="idle")return null;
    return run(fn);
  }
  function request(apply,back){
    if(pending||machine.state!=="idle"||!ask())return null;
    const token={};pending=token;
    return Object.freeze({
      confirm(){
        if(pending!==token||machine.state!=="confirm")return false;
        pending=null;
        return run(apply,token.decision);
      },
      cancel(){
        if(pending!==token||!cancel())return false;
        pending=null;
        try{back?.()}finally{token.decision?.(false)}
        return true;
      },
      get active(){return pending===token}
    });
  }
  function afterDecision(fn){
    if(!pending||pending.decision)return false;
    pending.decision=fn;
    return true;
  }
  return {write,request,afterDecision,get busy(){return machine.state!=="idle"||!!pending}};
}
if(typeof module!=="undefined"&&module.exports)module.exports={compileDecisions,createTransactionGate};
