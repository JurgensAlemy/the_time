// Contexto temático ligero y catálogo de conocimiento estable, todo offline.
// Las entradas no son frases de entrenamiento: se recuperan por categoría,
// entidad, intención y etiquetas. Ninguna entrada activa operaciones de The Time.
const key=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const has=(q,terms)=>terms.some(term=>(' '+q+' ').includes(' '+key(term)+' '));
const categories=[
    ['game',/\b(?:videojuegos?|video juegos?|gaming|juego(?:s)? (?:de|para) (?:pc|android|consola|celular|playstation|xbox|nintendo)|gamer)\b/],
    ['film',/\b(?:peliculas?|cine|largometrajes?|film(?:s)?|saga cinematografica)\b/],
    ['book',/\b(?:libros?|novelas?|lecturas?|literatura|cuentos?)\b/],
    ['music',/\b(?:musica|canciones?|album(?:es)?|cantantes?|bandas? musicales)\b/],
    ['travel',/\b(?:viajar|viajes?|turismo|destinos?|visitar|departamentos?|excursion(?:es)?)\b/],
    ['photo',/\b(?:fotografia|fotografos?|camara(?:s)?|fotos?|objetivos fotograficos|lentes?|milimetros)\b/],
    ['software',/\b(?:programacion|programar|lenguajes? de programacion|software|java|python|react native|react)\b/],
    ['sport',/\b(?:futbol|baloncesto|basquet|tenis|deporte(?:s)?|entrenar|driblar)\b/],
    ['food',/\b(?:recetas?|cocinar|comidas?|platos?|ingredientes?)\b/],
    ['series',/\b(?:series? de television|serie televisiva|series? de tv|episodios?|temporadas?)\b/],
];
const hints={
    game:'videojuegos (títulos reales, no ejercicios deportivos)',
    film:'películas (títulos o sagas, no otras franquicias)',
    book:'libros y obras literarias',
    music:'música y artistas',
    travel:'destinos de viaje',
    photo:'fotografía',
    software:'programación',
    sport:'deportes',
    food:'comida y cocina',
    series:'series de televisión',
};
const franchiseData=[
    {id:'mcu',aliases:['avengers','vengers','vengadores','marvel','mcu','universo cinematografico de marvel'],genre:'film',name:'Marvel / Avengers',
     first:['Iron Man (2008)','Los Vengadores (2012)'],
     order:'Si quieres recorrer el universo de Marvel por orden de estreno, empieza por Iron Man (2008). Si solo quieres la saga de Los Vengadores, la primera es Los Vengadores (2012).'},
    {id:'starwars',aliases:['star wars','la guerra de las galaxias'],genre:'film',name:'Star Wars',
     first:['Una nueva esperanza (1977)','La amenaza fantasma (1999)'],
     order:'Para ver Star Wars por orden de estreno, empieza por Una nueva esperanza (1977). Si prefieres seguir la historia cronológicamente, puedes empezar por La amenaza fantasma (1999).'},
    {id:'avatar',aliases:['avatar de james cameron','pelicula avatar','saga de avatar','peliculas de avatar'],genre:'film',name:'Avatar',
     first:['Avatar (2009)'],order:'Te recomendaría empezar por Avatar (2009), la primera película de la saga de James Cameron.'},
    {id:'harrypotter',aliases:['harry potter'],genre:'film',name:'Harry Potter',
     first:['Harry Potter y la piedra filosofal (2001)'],order:'Empieza por Harry Potter y la piedra filosofal (2001); así conoces a los personajes desde el principio.'},
    {id:'lotr',aliases:['el senor de los anillos','senor de los anillos','lord of the rings'],genre:'film',name:'El Señor de los Anillos',
     first:['La Comunidad del Anillo (2001)'],order:'Si te refieres a la trilogía de El Señor de los Anillos, empieza por La Comunidad del Anillo (2001).'},
    {id:'jurassic',aliases:['jurassic park','jurassic world','parque jurasico'],genre:'film',name:'Jurassic Park',
     first:['Jurassic Park (1993)'],order:'Para seguir la saga desde su origen, empieza por Jurassic Park (1993).'},
];
const works=[
    {domain:'game',name:'eFootball',aliases:['efootball'],tags:['fútbol','futbol','futbol europeo','futbol soccer','soccer','partidos','deporte','deportes'],reason:'puedes disputar partidos de fútbol con equipos y futbolistas'},
    {domain:'game',name:'EA Sports FC 24',aliases:['ea sports','fc 24','fifa'],tags:['fútbol','futbol','soccer','carrera','partidos','equipos'],reason:'combina partidos de fútbol y opciones de gestión de equipos'},
    {domain:'game',name:'Madden NFL 24',aliases:['madden'],tags:['futbol americano','nfl'],reason:'está centrado en el fútbol americano'},
    {domain:'game',name:'Minecraft',aliases:['minecraft'],tags:['construccion','creatividad','exploracion','supervivencia','sandbox','mundo abierto'],reason:'puedes explorar y construir a tu ritmo'},
    {domain:'game',name:'Stardew Valley',aliases:['stardew valley'],tags:['tranquilo','relajante','granja','simulacion','cozy'],reason:'es una opción tranquila para construir una granja y explorar'},
    {domain:'game',name:'Portal 2',aliases:['portal 2'],tags:['acertijos','puzles','rompecabezas','ingenio','cooperativo'],reason:'tiene acertijos creativos y una historia con humor'},
    {domain:'game',name:'Celeste',aliases:['celeste'],tags:['plataformas','desafio','dificil','retos'],reason:'es un juego de plataformas con retos progresivos'},
    {domain:'game',name:'Hades',aliases:['hades'],tags:['accion','roguelike','mitologia','combate'],reason:'mezcla combates rápidos con historia'},
    {domain:'game',name:'Forza Horizon 5',aliases:['forza horizon'],tags:['carreras','autos','coches','conduccion'],reason:'se centra en conducir distintos coches y explorar'},
    {domain:'game',name:'Age of Empires II',aliases:['age of empires'],tags:['estrategia','historia','civilizaciones','gestion'],reason:'te permite desarrollar civilizaciones y planear estrategias'},
    {domain:'game',name:'Rocket League',aliases:['rocket league'],tags:['coches','autos','futbol con coches','arcade'],reason:'mezcla fútbol con vehículos y partidas rápidas'},
    {domain:'game',name:'Hollow Knight',aliases:['hollow knight'],tags:['exploracion','aventura','metroidvania','combate'],reason:'combina exploración con desafíos de habilidad'},
    {domain:'game',name:'Resident Evil 2',aliases:['resident evil'],tags:['terror','horror','suspenso','supervivencia'],reason:'es una aventura de terror y supervivencia'},
    {domain:'film',name:'Interstellar',aliases:['interstellar','interestelar'],tags:['ciencia ficcion','espacio','emocion','aventura'],reason:'combina viajes espaciales con una historia familiar'},
    {domain:'film',name:'The Matrix',aliases:['matrix'],tags:['ciencia ficcion','accion','realidad virtual'],reason:'tiene acción y una idea interesante sobre la realidad'},
    {domain:'film',name:'Coco',aliases:['coco'],tags:['animacion','familia','emocion'],reason:'tiene una historia emotiva sobre la familia'},
    {domain:'film',name:'Jurassic Park',aliases:['jurassic park'],tags:['dinosaurios','aventura','ciencia ficcion'],reason:'combina aventura y dinosaurios'},
    {domain:'film',name:'El viaje de Chihiro',aliases:['chihiro'],tags:['animacion','fantasia','aventura','japon'],reason:'tiene un mundo fantástico y una historia muy imaginativa'},
    {domain:'film',name:'El Señor de los Anillos: La Comunidad del Anillo',aliases:['el senor de los anillos'],tags:['fantasia','aventura','epico'],reason:'es una aventura fantástica que presenta una gran historia'},
    {domain:'film',name:'El gran hotel Budapest',aliases:['gran hotel budapest'],tags:['comedia','aventura','humor'],reason:'combina humor con una estética muy particular'},
    {domain:'book',name:'El principito',aliases:['el principito'],tags:['corto','reflexion','amistad','fantasia','principiante'],reason:'es una lectura corta y reflexiva'},
    {domain:'book',name:'Viaje al centro de la Tierra',aliases:['viaje al centro de la tierra'],tags:['aventura','ciencia ficcion','exploracion'],reason:'ofrece una aventura imaginativa y de exploración'},
    {domain:'book',name:'Orgullo y prejuicio',aliases:['orgullo y prejuicio'],tags:['romance','clasico'],reason:'es una novela clásica sobre relaciones y prejuicios'},
    {domain:'book',name:'Cuentos de Edgar Allan Poe',aliases:['edgar allan poe'],tags:['terror','misterio','relatos','cuentos'],reason:'puedes empezar por relatos breves de misterio y terror'},
];
const reference=/\b(?:al respecto|sobre (?:ellas|ellos|ella|el|eso|esas|esos)|de (?:ellas|ellos|las dos|los dos|esa|ese)|toda la saga|cual (?:de ellas|de ellos|me recomiend\w*|me recomend\w*)|cual (?:seria|es) la primera|esa (?:pelicula|serie|saga)|ese (?:juego|videojuego)|lo (?:que dijiste|anterior)|otra de esas|y cual|y que|entonces|para completar|otra opcion|otra alternativa|otro videojuego|otro juego|otra pelicula|alguno mas|cual despues)\b/;
const newTopic=/\b(?:cambiando de tema|otro tema|otra curiosidad|otra consulta|otra pregunta|por cierto|olvida eso)\b/;
const askOrder=/\b(?:primera|primero|empezar|comenzar|inicio|orden|cronolog\w*|completar (?:toda )?(?:la )?saga)\b/;
const askRecommend=/\b(?:recomend\w*|recomiend\w*|aconsej\w*|sugier\w*|suger\w*|conoces (?:algun|alguna)|dime (?:un|una|uno|otro|otra)|dame (?:un|una|uno|otro|otra)|(?:dar|decir|mostrar|mencionar) (?:un|una|uno de los|algun|alguna)|(?:cual|que) (?:juego|videojuego|pelicula|libro) (?:pued\w*|podr\w*|deber\w*|mejor)|otra (?:opcion|alternativa)|algun\w* mas)\b/;
const actionRisk=/^(?:(?:oye|mira|por favor|jk|juan|sebastian) )*(?:crea|edita|borra|elimina|agenda|anota|guarda|actualiza|modifica|cambia)\b/;
function franchise(q){return franchiseData.find(x=>has(q,x.aliases.filter(a=>a!=='vengers'||/\b(?:saga|peliculas?|cine|marvel|viendo|ver)\b/.test(q))))||null;}
function directDomain(q){
    const known=franchise(q);
    const match=categories.find(([,rx])=>rx.test(q));
    return match?.[0]||known?.genre||(/\b(?:saga|trilogia) de\b/.test(q)?'film':'');
}
// Extrae una entidad acotada de una mención del usuario. El catálogo resuelve
// alias conocidos; en otros temas no presume conocer la entidad.
function topicOf(raw,domain){
    const q=key(raw),known=franchise(q);
    if(known&&domain==='film')return known.name;
    if(domain==='film'){
        const m=String(raw).match(/\b(?:pel[ií]cula|saga|trilog[ií]a)\s+(?:de|llamada|titulada)\s+([^?.,;!]{2,65})/iu);
        if(m){const t=m[1].split(/\s+(?:que|para|y quiero|y quisiera|actualmente)\b/i)[0].trim();if(t&&!/^(?:una|un|algo|las|los|el|la|terror|accion|comedia|ciencia ficcion|aventura)\b/i.test(key(t)))return t.slice(0,60);}
    }
    if(domain==='game'){
        for(const w of works)if(w.domain==='game'&&has(q,w.aliases))return w.name;
        if(/\bfutbol americano\b/.test(q))return 'fútbol americano';
        if(/\bfutbol\b/.test(q))return 'fútbol';
    }
    return '';
}
function isRealSport(q){return /\b(?:en la cancha|jugar en la cancha|entrenar|practicar (?:el )?futbol|como (?:driblar|patear|marcar|mejorar mi tecnica))\b/.test(q);}
export function buildTopicFrame(messages,{safeUser=()=>true}={}){
    const current=messages.at(-1);if(!current||current.role!=='user'||!safeUser(current))return null;
    const raw=String(current.content||''),q=key(raw);
    if(!q||actionRisk.test(q))return null;
    const explicit=directDomain(q);
    let domain=explicit,topic=topicOf(raw,domain),anchor='',source=raw;
    let priorDomain='',priorTopic='',priorText='';
    const reset=newTopic.test(q)&&!reference.test(q);
    if(!reset){
        let seen=0;
        for(let i=messages.length-2;i>=0;i--){
            const m=messages[i];if(m.role!=='user')continue;
            if(++seen>4||!safeUser(m))break;
            const prev=key(m.content),d=directDomain(prev);
            if(d){
                if(priorDomain&&priorDomain!==d)break;
                if(!priorDomain){priorDomain=d;priorText=String(m.content);}
                if(!priorTopic)priorTopic=topicOf(m.content,d);
                if(priorTopic||newTopic.test(prev))break;
            }
            if(newTopic.test(prev))break;
        }
    }
    // "juego de fútbol" después de "videojuego" no significa que quiera jugar
    // al deporte físico. Si pide entrenamiento real, se respeta el cambio.
    if(!reset&&priorDomain==='game'&&domain==='sport'&&!isRealSport(q)&&/\b(?:juego|jugar|recomend\w*|recomiend\w*|que jugar)\b/.test(q))domain='game';
    if(!domain&&priorDomain&&reference.test(q))domain=priorDomain;
    if(domain===priorDomain&&priorText&&!reset){
        const refers=reference.test(q)||(!explicit&&!topic&&askRecommend.test(q))||(explicit==='sport'&&domain==='game');
        if(refers){
            anchor=priorText.slice(0,145);
            if(!topic)topic=priorTopic;
        }
    }
    if(!topic)topic=topicOf(raw,domain);
    if(!domain)return null;
    const contextText=key(raw+' '+(anchor||'')+' '+topic);
    const alternative=/\b(?:otr[oa] (?:juego|videojuego|opcion|alternativa|pelicula|libro)|algun[oa] mas|dame otr[oa])\b/.test(q);
    const excluded=alternative?works.filter(w=>messages.slice(-8,-1).some(m=>m.role==='assistant'&&m.scope!=='action'&&has(key(m.content),[w.name]))).map(w=>w.name):[];
    const known=(domain==='film'&&(franchise(key(raw))||franchise(key(topic))||(anchor&&franchise(key(anchor)))))||null;
    const intent=domain==='film'&&askOrder.test(q)&&(known||topic||/\bsaga\b/.test(q))?'order':askRecommend.test(q)?'recommend':'chat';
    // Una recomendación temporal no debe prometer catálogo de estrenos actual.
    const currentInfo=/\b(?:actualmente|actualidad|nuev[oa]s?|hoy|ultima(?:s)?|ultimo(?:s)?|recientes?|202[5-9])\b/.test(q);
    return {domain,topic,anchor,source,intent,known,contextText,currentInfo,excluded};
}
function relevantWorks(frame){
    let choices=works.filter(w=>w.domain===frame.domain&&!frame.excluded.includes(w.name));
    const q=frame.contextText;
    if(frame.domain==='game'){
        if(/\bfutbol americano\b/.test(q))choices=choices.filter(w=>has(key(w.tags.join(' ')),['futbol americano']));
        else if(/\bfutbol\b/.test(q)&&!/\bfutbol con coches\b/.test(q))choices=choices.filter(w=>has(key(w.tags.join(' ')),['futbol'])&&!has(key(w.tags.join(' ')),['futbol americano','futbol con coches']));
        else if(/\bfutbol con coches\b/.test(q))choices=choices.filter(w=>w.name==='Rocket League');
    }
    const score=w=>w.tags.reduce((n,t)=>n+(has(q,[t])?key(t).split(' ').length+1:0),0);
    const ranked=choices.map((w,i)=>({w,i,score:score(w)})).sort((a,b)=>b.score-a.score||a.i-b.i);
    // No uses una ficha genérica de fútbol al pedir un género distinto.
    if(ranked.length&&ranked[0].score===0){
        // Solo resolver directamente peticiones amplias; un género que no
        // conocemos debe pasar al modelo, no a un título al azar.
        const broad=/\b(?:algun(?:a)? (?:videojuego|juego|pelicula|libro)|(?:un|una|uno de los) (?:videojuego|juego|pelicula|libro)s?|(?:otro|otra) (?:videojuego|juego|pelicula|libro))\b/.test(q);
        const specific=/\b(?:de|sobre|con|sin|para) (?!los\b|las\b|un\b|una\b)(?:[a-z]{3,})\b/.test(key(frame.source));
        if(!broad||specific)return [];
        const defaults={game:'Minecraft',film:'Interstellar',book:'El principito'};
        return [choices.find(w=>w.name===defaults[frame.domain])||ranked[0].w];
    }
    return ranked.filter(v=>v.score>0).slice(0,2).map(v=>v.w);
}
export function topicPrompt(frame){
    if(!frame)return '';
    const lines=frame.topic?[]:['Tema: '+hints[frame.domain]+'.'];
    if(frame.topic)lines.push('Tema: '+frame.topic+'.');
    if(frame.intent==='recommend')lines.push('Recomienda algo concreto y por qué.');
    if(frame.intent==='order')lines.push('Indica el orden y su criterio.');
    if(frame.currentInfo)lines.push('No inventes novedades.');
    return lines.join(' ');
}
// Respuestas con evidencia exacta recuperada del catálogo, independientes
// del LLM. No inventan disponibilidad ni afirman que sean títulos recientes.
export function groundedTopicReply(frame){
    if(!frame)return '';
    if(frame.known&&frame.domain==='film'&&(frame.intent==='order'||frame.intent==='recommend'&&/\b(?:saga|franquicia)\b/.test(key(frame.source)))){
        return frame.known.order+(frame.currentInfo?' No puedo comprobar estrenos recientes sin conexión.':'');
    }
    if(frame.intent!=='recommend'||!['game','film','book'].includes(frame.domain))return '';
    if(/\b(?:y ademas|y tambien|y explica|y dime|y como|y cual|o (?:una|un) (?:pelicula|libro|videojuego)|cuantos|cuantas|cuando|quien|donde)\b/.test(key(frame.source)))return '';
    // Si preguntó por un título concreto o por los estrenos más recientes no
    // convertirlo a la fuerza en otra recomendación.
    if(frame.domain==='film'&&frame.topic)return '';
    if(frame.currentInfo||/\b(?:gratis|gratuit[oa]s?|precio|cuesta|requisitos|compatible|sin internet|sin conexion|celular|android|ios|playstation|xbox|switch|pc|multijugador|online|opiniones|criticas|premios|gano|clasificacion)\b/.test(key(frame.source)))return '';
    if(frame.domain==='game'&&frame.topic&&!['fútbol','fútbol americano'].includes(frame.topic))return '';
    if(/\b(?:explicame|como funciona|que significa|que es|de que trata|quien creo|porque|por que)\b/.test(key(frame.source)))return '';
    const options=relevantWorks(frame);
    if(!options.length)return '';
    const w=options[0],q=frame.contextText;
    const general=!w.tags.some(t=>has(q,[t]));
    return ({game:'Podrías probar ',film:'Podrías ver ',book:'Podrías leer '}[frame.domain])+w.name+'. '+w.reason.charAt(0).toUpperCase()+w.reason.slice(1)+'.'+(general?' ¿Qué tipo de '+({game:'juegos',film:'películas',book:'libros'}[frame.domain])+' te gusta más?':'');
}
