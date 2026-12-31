// Synthetic typed position claims. Real connectors require separate authorization and adapters.
const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype,exact=(x,ks)=>obj(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k)),n=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max,id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(x),unique=xs=>new Set(xs).size===xs.length;
const dense=(a,max)=>Array.isArray(a)&&a.length<=max&&Array.from({length:a.length},(_,i)=>Object.hasOwn(a,i)).every(Boolean);
const goalKeys=['minCash','minCashFloor','maxUnpaid','minPrototype','minSkill','minFulfilled','maxMissed','minRestDays'];
export const POSITION_CLAIMS=Object.freeze({
 position_opening_cash:{field:'openingCash',source:'money',unit:'USD',validate:x=>n(x,0,1000000)},
 position_day_budgets:{field:'dayBudgets',source:'time',unit:'hours_schedule',validate:x=>dense(x,90)&&x.length>0&&x.every((b,i)=>exact(b,['day','hours'])&&b.day===i+1&&n(b.hours,0,16))},
 position_commitments:{field:'commitments',source:'time',unit:'commitment_schedule',validate:x=>dense(x,180)&&x.every(c=>exact(c,['id','dueDay','hours','availability','status'])&&id(c.id)&&n(c.dueDay,1,90)&&n(c.hours,1,16)&&['on_day','by_deadline'].includes(c.availability)&&['confirmed','optional'].includes(c.status))&&unique(x.map(c=>c.id))},
 position_income:{field:'income',source:'opportunities',unit:'offer_schedule',validate:x=>exact(x,['kind','offers'])&&['none','variable','recurring'].includes(x.kind)&&dense(x.offers,365)&&!(x.kind==='none'&&x.offers.length)&&x.offers.every(o=>exact(o,['id','day','hours','pay','payDay'])&&id(o.id)&&n(o.day,1,90)&&n(o.hours,1,16)&&n(o.pay,1,100000)&&n(o.payDay,o.day+1,455))&&unique(x.offers.map(o=>o.id))},
 position_expenses:{field:'expenses',source:'money',unit:'USD_schedule',validate:x=>dense(x,365)&&x.every(e=>exact(e,['id','day','amount'])&&id(e.id)&&n(e.day,1,90)&&n(e.amount,0,100000))&&unique(x.map(e=>e.id))},
 position_starting_prototype:{field:'startingPrototype',source:'capability',unit:'count',validate:x=>n(x,0,100)},
 position_starting_skill:{field:'startingSkill',source:'capability',unit:'count',validate:x=>n(x,0,1000)},
 position_horizon:{field:'horizon',source:'values',unit:'days',validate:x=>[7,30,90].includes(x)},
 position_goals:{field:'goals',source:'values',unit:'goal_targets',validate:x=>obj(x)&&Object.keys(x).length>0&&Object.keys(x).every(k=>goalKeys.includes(k)&&n(x[k],0,1000000))},
 position_priority:{field:'priority',source:'values',unit:'ordered_goal_keys',validate:x=>dense(x,20)&&x.length>0&&unique(x)&&x.every(k=>goalKeys.includes(k))}
});
for(const c of Object.values(POSITION_CLAIMS))Object.freeze(c);
