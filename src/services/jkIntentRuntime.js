import model from './jkIntentModel.json';

// Modelo lineal realmente entrenado. La inferencia es local y no modifica datos.
// Características de palabras, bigramas y subpalabras; idénticas al entrenamiento.
export const normalizeIntent=value=>String(value??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();
function hash(value){
    let h=2166136261;
    for(let i=0;i<value.length;i++)h=Math.imul(h^value.charCodeAt(i),16777619)>>>0;
    return h&(model.dimensions-1);
}
function features(text){
    const words=normalizeIntent(text).split(/\s+/).filter(Boolean).slice(0,100),f=new Set();
    for(let i=0;i<words.length;i++){
        const w=words[i],p='^'+w+'$';
        f.add(hash('w:'+w));
        if(i+1<words.length)f.add(hash('b:'+w+' '+words[i+1]));
        for(const n of [3,4])for(let j=0;j<=p.length-n;j++)f.add(hash('c:'+p.slice(j,j+n)));
    }
    return [...f];
}
let weights;
export function classifyJKIntent(text){
    const f=features(text);
    if(!f.length)return {intent:'chat',accepted:false,score:0,margin:0};
    if(!weights){const decoded=atob(model.weights);weights=Int8Array.from(decoded,c=>c.charCodeAt(0));}
    const scale=1/Math.sqrt(f.length);
    let first=-Infinity,second=-Infinity,id=-1;
    for(let i=0;i<model.labels.length;i++){
        let sum=0;const offset=i*model.dimensions;
        for(const j of f)sum+=weights[offset+j];
        const score=model.bias[i]+sum*model.scales[i]*scale;
        if(score>first){second=first;first=score;id=i;}else if(score>second)second=score;
    }
    return {intent:model.labels[id],score:first,margin:first-second,accepted:first>=model.minScore&&first-second>=model.margin};
}
