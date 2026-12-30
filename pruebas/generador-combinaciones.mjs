// Deterministic synthetic test generator; does not train the LLM.
// All expected fields are independently generated before formatting the utterance.
import {recognizeJKStructured} from './jkStructuredService.js';
import {performance} from 'node:perf_hooks';
import fs from 'node:fs';
const N=500000;
const leads=['Crea una nota','Haz una nota','Quiero que me crees una nota','Mira, me gustaría que crearas una nota','Necesito que registres una nota','Agrega una nota','Guarda una nota','Oye, ¿puedes crear una nota','Ya, quisiera que me crearas una nota','Hola, por favor, crea una nota'];
const categories=[['personal','personal'],['universidad','university'],['trabajo','work'],['ideas','ideas'],['otros','other']];
const types=[['texto','text'],['lista de verificación','checklist']];
const titles=['Cocina','Viajes','Proyecto final','Lectura','Revisión','Plan semanal','Películas','Compras','Matemática','Fotografía','Regalos','Tareas domésticas','Dibujo','Jardín','Música','Entrenamiento','Presentación','Estudio','Vacaciones','Presupuesto','Perú','Recetas','Ideas creativas','Escritura','Tecnología'];
const contents=['arroz con pollo, puré y seco','pan, leche y huevos','lápiz, papel y regla','leer, practicar y revisar','arreglar, limpiar y ordenar','cámara, trípode y batería','Cusco, Arequipa y Piura','revisar apuntes, practicar ejercicios y estudiar','azul, verde y rojo','agenda, cuaderno y carpeta','agua, fruta y café','leer capítulo uno, capítulo dos y capítulo tres','preparar informe, corregir errores y enviar','peras, naranjas y uvas','comprar flores, cocinar y salir','mapa, brújula y botella','practicar escalas, acordes y ritmo','calcular costos, revisar gastos y comparar','diseñar portada, hacer boceto y revisar','escribir, editar y guardar','caminar, descansar y escuchar','ordenar documentos, revisar y archivar','hacer boceto, pintar y secar','cortar, pegar y decorar','probar el código, revisar cambios y compilar'];
function perms(a){return a.length?a.flatMap((v,i)=>perms(a.filter((_,j)=>j!==i)).map(p=>[v,...p])):[[]]}
const orders=perms([0,1,2,3]);
const variants=[
 (title,content,type,category)=>['título: '+title,'contenido: '+content,'tipo: '+type,'categoría: '+category],
 (title,content,type,category)=>['llamada '+title,'que contenga '+content,'de tipo '+type,'en la categoría '+category],
 (title,content,type,category)=>['con el título '+title,'con el contenido '+content,'en formato '+type,'clasificada en '+category],
];
const start=performance.now(),errors=[];let total=0,passed=0;
outer:for(const title of titles)for(const content of contents)for(const [type,t] of types)for(const [category,c] of categories)for(const order of orders)for(const variant of variants)for(const lead of leads){
 const parts=variant(title,content,type,category);
 const query=lead+', '+order.map(i=>parts[i]).join(', ')+', por favor.';
 const expected={kind:'note',title,content:t==='checklist'?content.split(/[,;\n]|\s+y\s+/i).map(x=>x.trim()).filter(Boolean).join('\n'):content,type:t,category:c};
 const actual=recognizeJKStructured(query)?.action?.draft;
 const ok=actual&&Object.keys(expected).every(k=>expected[k]===actual[k]);
 total++;if(ok)passed++;else if(errors.length<15)errors.push({query,expected,actual});
 if(total%100000===0)console.log('Combinaciones revisadas:',total,'correctas:',passed);
 if(total===N)break outer;
}
const report={total,passed,failed:total-passed,elapsedMs:Math.round(performance.now()-start),errors,scope:'Combinaciones sintéticas deterministas de títulos, contenidos, tipos, categorías, formas de pedir y los 24 órdenes de campos. No son ejemplos de voz real, entrenamiento, ni prueba de inteligencia general.'};
fs.writeFileSync('/tmp/jk-structured-corpus.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));process.exitCode=total===N&&passed===total?0:1;
