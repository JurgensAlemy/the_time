// Consultas verificables que no deben depender de lo que invente el modelo.
// No ejecuta operaciones, modifica el perfil ni interpreta comandos destructivos.

function normalizeQuestion(value) {
    return String(value ?? '')
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLocaleLowerCase('es-PE')
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim()
        .replace(/\s+/g, ' ');
}

function getMemory(state, kind) {
    return [...state.memories].reverse().find(item => item.kind === kind)?.text?.trim() || '';
}

function finishSentence(value) {
    return /[.!?]$/.test(value) ? value : value + '.';
}

function answerNoteQuestion(question, memories) {
    const asks = /\b(?:cual es|cuales son|dime|dices|digas|recuerdas|sabes|acuerdas de)\s+mi(?:s)?\s+/;
    if (!asks.test(question)) return null;
    for (const memory of [...memories].reverse()) {
        if (memory.kind !== 'note') continue;
        const fact = memory.text.match(/^mi\s+(.{1,70}?)\s+es\s+(.+)$/iu);
        if (!fact) continue;
        const subject = normalizeQuestion(fact[1]);
        if (subject.length < 2) continue;
        // Exact match of the remembered subject (no broad substring or inference).
        const match = asks.exec(question);
        if (!match) continue;
        const rest = question.slice(match.index + match[0].length);
        if (rest === subject || rest === subject + ' por favor' || rest === subject + ' porfa'
            || rest === subject + ' que te dije' || rest === subject + ' que te conte') {
            return finishSentence('Según lo que guardé, tu ' + fact[1] + ' es ' + fact[2]);
        }
    }
    return null;
}

export function answerJKKnownQuestion(text, state, profile) {
    const q = normalizeQuestion(text);
    if (!q) return null;

    // Conservar preguntas o tareas complejas para el modelo/ejecutor adecuado.
    if (/\b(?:agenda(?:me)?|crea(?:me)?|elimina|borra|edita|actualiza|programa|anota|cancela|envia)\b/.test(q)) {
        return null;
    }

    const userName =
        /\b(?:como me llamo|me llamo como|cual es mi nombre|mi nombre es cual|que nombre tengo|con que nombre me tienes|cual es el nombre que te dije|como se llama el usuario)\b/.test(q)
        || /\b(?:dime|dices|digas|recuerdas|sabes|acuerdas de|conoces)\s+mi nombre\b/.test(q);
    const assistantName =
        /\b(?:te llamas jk|te llamas juan|eres jk|eres juan|por que respondes a jk|por que te llamas jk)\b/.test(q)
        ||         /\b(?:como te llamas|como es tu nombre|te llamas como|cual es tu nombre|tu nombre es cual|quien eres|como se llama el asistente)\b/.test(q)
        || /\b(?:dime|dices|digas|recuerdas|sabes|acuerdas de)\s+tu nombre\b/.test(q);
    const userColor =
        /\b(?:cual es mi color favorito|mi color favorito es cual|que color me gusta|que color es mi favorito|que color te dije que me gusta)\b/.test(q)
        || /\b(?:dime|dices|digas|recuerdas|sabes|acuerdas de)\s+mi color favorito\b/.test(q)
        || (userName && /\by\s+(?:mi\s+)?color favorito\b/.test(q));
    const assistantColor =
        /\b(?:cual es tu color favorito|que color te gusta|que color tienes configurado)\b/.test(q)
        || /\b(?:dime|dices|digas)\s+tu color favorito\b/.test(q);

    const replies = [];
    if (userName) {
        const name = getMemory(state, 'name') || profile.name;
        replies.push(name
            ? finishSentence('Te llamas ' + name)
            : 'Todavía no tengo guardado tu nombre. Puedes decírmelo y lo recordaré.');
    }
    if (userColor) {
        const color = getMemory(state, 'color');
        replies.push(color
            ? finishSentence('Tu color favorito es ' + color)
            : profile.color
                ? 'En tu perfil tienes configurado el color ' + profile.color + '. Aún no me has dicho cómo lo llamas.'
                : 'Todavía no tengo guardado tu color favorito.');
    }
    if (assistantName) {
        const name = state.preferences.name;
        replies.push(finishSentence('Yo me llamo ' + name + ', soy tu asistente personal de The Time'));
        if(name.toLowerCase()!=='jk'&&/\bjk\b/.test(q))replies.push('JK es mi nombre original y también lo reconozco como alias; mi nombre personalizado sigue siendo '+name+'.');
        if (/\b(?:que puedes hacer|en que me puedes ayudar|para que sirves)\b/.test(q)) {
            replies.push('Puedo conversar por voz y texto, guardar recuerdos, consultar tu agenda y tus notas, y preparar actividades, recordatorios y notas para guardar con tu confirmación.');
        }
    }
    if (assistantColor) {
        replies.push('Mi color de diseño está configurado como ' + state.preferences.color + '.');
    }
    if (replies.length) return replies.join(' ');

    if (/\b(?:que puedes hacer|en que me puedes ayudar|para que sirves|cuales son tus funciones)\b/.test(q)) {
        return 'Puedo conversar sin internet por voz o texto, recordar tus preferencias, consultar tu agenda y tus notas, y preparar actividades, recordatorios, notas y listas para guardar con tu confirmación. Puedo consultar tu ciclo, cursos, docentes, horarios y pendientes académicos, y preparar actividades académicas vinculadas a tu agenda. Si está activado tu apartado especial, puedo consultar el aniversario, deseos, momentos, fechas y cantidad de cartas, así como preparar nuevos deseos, recuerdos y fechas especiales locales. Además puedo abrir pantallas de The Time, generar copias de seguridad cifradas desde una tarjeta privada, y guiarte hacia cuenta y sincronización, y preparar cambios de configuración con tu confirmación. También puedo preparar la edición o eliminación de notas y actividades individuales y marcar actividades como completadas o pendientes, siempre con confirmación.';
    }
    return answerNoteQuestion(q, state.memories);
}
