// Respuestas rápidas con contenido verificado; no necesitan inferencia del modelo.
// La mayoría de respuestas comienzan por el contenido; evita fórmulas repetidas.
const introductions={
    cercano:['','Mira, ','','Te cuento: ','','A ver, ','','Bien, ','','Por supuesto. '],
    tranquilo:['','Veamos. ','','Con gusto. ','','Te cuento: ',''],
    alegre:['','¡Perfecto! ','','¡Por supuesto! ','','Mira, ',''],
    directo:[''],
};
let turn=0,lastPrefix=null;
export function naturalJK(text,personality='cercano',variant=0) {
    const options=introductions[personality]||introductions.cercano;
    let i=(turn++ + Math.abs(variant))%options.length,prefix=options[i];
    // Nunca repetir una introducción verbal consecutivamente.
    if(prefix&&prefix===lastPrefix)prefix='';
    lastPrefix=prefix;
    // No preponer expresiones delante de una pregunta o de un mensaje de error.
    return /^(?:¿|No pude|No encontré|Todavía no)/i.test(text)?text:prefix+text;
}

export function readableDate(date) {
    const [y,m,d]=String(date||'').split('-').map(Number);
    if(!y||!m||!d)return 'sin fecha';
    return new Intl.DateTimeFormat('es-PE',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date(y,m-1,d,12));
}
export function readableTime(time) {
    if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time||''))return 'sin hora definida';
    const [h,m]=time.split(':').map(Number);
    const part=h<6?'de la madrugada':h<12?'de la mañana':h<19?'de la tarde':'de la noche';
    if(h===12&&m===0)return 'mediodía';
    if(h===0&&m===0)return 'medianoche';
    return (h%12||12)+(m?' y '+m:'')+' '+part;
}
export function joinSpoken(values) {
    if(values.length<2)return values[0]||'';
    return values.slice(0,-1).join(', ')+' y '+values.at(-1);
}
