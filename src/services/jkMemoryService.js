import { db } from './database';
import { answerJKKnownQuestion } from './jkKnowledgeService';

const KEY = 'jk:localState';
export const MAX_MEMORIES = 24;
export const MAX_MESSAGES = 80;
export const MAX_JK_INPUT = 1500;
const PERSONALITIES = ['cercano', 'tranquilo', 'alegre', 'directo'];
export const JK_DEFAULTS = Object.freeze({
    name: 'JK',
    personality: 'cercano',
    color: '#9471dc',
    autoLearn: true,
    voiceEnabled: true,
    language: 'es',
    englishVoiceId: '',
    autoSendVoice: false,
    voiceId: '',
    voiceRate: 0.90,
    voicePitch: 0.90,
});

export function cleanJKText(value, max = MAX_JK_INPUT) {
    return String(value ?? '')
        .replace(/<\|[\s\S]*?\|>/g, '')
        .replace(/\u0000/g, '')
        .trim()
        .slice(0, max);
}

function id() {
    return crypto.randomUUID();
}

function normalizeSettings(raw = {}) {
    return {
        name: cleanJKText(raw?.name, 24).replace(/[\r\n]/g, ' ') || JK_DEFAULTS.name,
        personality: PERSONALITIES.includes(raw?.personality) ? raw.personality : JK_DEFAULTS.personality,
        color: /^#[\da-f]{6}$/i.test(raw?.color ?? '') ? raw.color : JK_DEFAULTS.color,
        autoLearn: raw?.autoLearn !== false,
        voiceEnabled: raw?.voiceEnabled !== false,
        language: raw?.language === 'en' ? 'en' : 'es',
        englishVoiceId: cleanJKText(raw?.englishVoiceId, 200),
        autoSendVoice: raw?.autoSendVoice === true,
        voiceId: cleanJKText(raw?.voiceId, 200),
        voiceRate: Number.isFinite(raw?.voiceRate) ? Math.max(0.8, Math.min(1.2, raw.voiceRate)) : JK_DEFAULTS.voiceRate,
        voicePitch: Number.isFinite(raw?.voicePitch) ? Math.max(0.8, Math.min(1.2, raw.voicePitch)) : JK_DEFAULTS.voicePitch,
    };
}

function normalize(raw = {}) {
    return {
        version: 1,
        preferences: normalizeSettings(raw?.preferences),
        memories: (Array.isArray(raw?.memories) ? raw.memories : [])
            .filter(item => item && typeof item.id === 'string' && ['name', 'color', 'note'].includes(item.kind))
            .map(item => ({
                id: item.id,
                kind: item.kind,
                text: cleanJKText(item.text, 180),
                updatedAt: String(item.updatedAt || ''),
            }))
            .filter(item => item.text)
            .slice(-MAX_MEMORIES),
        messages: (Array.isArray(raw?.messages) ? raw.messages : [])
            .filter(item => item && typeof item.id === 'string' && ['user', 'assistant'].includes(item.role))
            .map(item => ({
                id: item.id,
                role: item.role,
                scope:item.scope === 'action' || item.scope === 'english' ? item.scope : 'chat',
                content: cleanJKText(item.content, item.role === 'user' ? MAX_JK_INPUT : 2000),
                createdAt: String(item.createdAt || ''),
            }))
            .filter(item => item.content)
            .slice(-MAX_MESSAGES),
    };
}

export async function getJKState() {
    return normalize((await db.settings.get(KEY))?.value);
}

// Un único registro local, sin migración del esquema de Dexie.
async function updateState(change) {
    return db.transaction('rw', db.settings, async () => {
        const state = await getJKState();
        const result = change(state);
        await db.settings.put({ key: KEY, value: normalize(state) });
        return result;
    });
}

export async function saveJKPreferences(preferences) {
    return updateState(state => {
        state.preferences = normalizeSettings({ ...state.preferences, ...preferences });
    });
}

function equivalent(text) {
    return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es-PE').trim();
}

function remember(state, kind, value) {
    const text = cleanJKText(value, 180).replace(/\s+/g, ' ');
    if (!text) return false;
    const existing = state.memories.findIndex(item => kind === 'note'
        ? item.kind === 'note' && equivalent(item.text) === equivalent(text)
        : item.kind === kind);
    if (existing < 0 && state.memories.length >= MAX_MEMORIES) return false;
    const memory = { id: existing < 0 ? id() : state.memories[existing].id, kind, text, updatedAt: new Date().toISOString() };
    if (existing >= 0) state.memories.splice(existing, 1);
    state.memories.push(memory);
    return true;
}

export async function addJKMemory(text) {
    if (!cleanJKText(text, 180)) throw new Error('Escribe algo que JK deba recordar.');
    return updateState(state => {
        if (!remember(state, 'note', text)) throw new Error('Memoria llena. Borra un recuerdo primero.');
    });
}

export async function deleteJKMemory(memoryId) {
    return updateState(state => {
        state.memories = state.memories.filter(item => item.id !== memoryId);
    });
}

export async function clearJKData({ history = false, memory = false } = {}) {
    return updateState(state => {
        if (history) state.messages = [];
        if (memory) state.memories = [];
    });
}

function preferenceValue(value, limit) {
    return cleanJKText(value, limit)
        .split(/[,.;!?\r\n]|\s+(?:y|pero|porque|aunque)\s+/i)[0]
        .trim();
}

// Solo se aprenden declaraciones sencillas escritas por el usuario;
// nunca se toman "recuerdos" extraídos de respuestas de la IA.
export function learnJKPreferences(state, text) {
    if (!state.preferences.autoLearn || /[?¿]/.test(text)) return;
    const name = text.match(/(?:^|[,.!;]\s*|\by\s+)(?:me llamo|mi nombre es)\s+(.+)/i);
    const color = text.match(/(?:^|[,.!;]\s*|\by\s+)mi color favorito es\s+(.+)/i);
    if (name) {
        const value = preferenceValue(name[1], 60);
        if (/^[\p{L}][\p{L}\p{M} '\u2019-]{0,59}$/u.test(value)
            && !/^(?:qu[eé]|cu[aá]l|c[oó]mo|no s[eé]|te acuerdas|recuerdas)(?:\s|$)/i.test(value)) remember(state, 'name', value);
    }
    if (color) {
        const value = preferenceValue(color[1], 40);
        if (/^[\p{L}][\p{L}\p{M} -]{0,39}$/u.test(value)
            && !/^(?:qu[eé]|cu[aá]l|c[oó]mo|no s[eé]|te acuerdas|recuerdas)(?:\s|$)/i.test(value)) remember(state, 'color', value);
    }
}

function pushMessage(state, role, content, scope='chat') {
    state.messages.push({
        id: id(), role, scope,
        content: cleanJKText(content, role === 'user' ? MAX_JK_INPUT : 2000),
        createdAt: new Date().toISOString(),
    });
    state.messages = state.messages.slice(-MAX_MESSAGES);
}

export async function saveJKUserMessage(input) {
    const text = cleanJKText(input);
    if (!text) throw new Error('Escribe un mensaje.');
    const profile = await getJKProfileContext();
    return updateState(state => {
        pushMessage(state, 'user', text);

        // La petición explícita funciona aunque esté desactivado el aprendizaje automático.
        const explicit = text.match(/^(?:recuerda que\s+|recuerda(?: esto)?\s*:\s*|acu[eé]rdate de que\s+)(.+)$/is);
        if (explicit) {
            const tooLong = explicit[1].trim().length > 180;
            const saved = !tooLong && remember(state, 'note', explicit[1]);
            const reply = tooLong
                ? 'Ese recuerdo es demasiado largo. Divídelo en partes de hasta 180 caracteres.'
                : saved
                    ? 'Listo, lo guardé en mi memoria local.'
                    : 'Mi memoria está llena. Puedes borrar un recuerdo desde Personalizar.';
            pushMessage(state, 'assistant', reply);
            return { reply };
        }

        if (/^(?:¿\s*)?(?:qu[eé] recuerdas de m[ií]|qu[eé] tienes en tu memoria)[?!.\s]*$/i.test(text)) {
            const reply = state.memories.length
                ? 'Esto tengo guardado en mi memoria local:\n' + state.memories.map(memory => {
                    const label = memory.kind === 'name' ? 'Nombre preferido' : memory.kind === 'color' ? 'Color favorito' : 'Recuerdo';
                    return '• ' + label + ': ' + memory.text;
                }).join('\n')
                : 'Aún no tengo recuerdos guardados. Puedes decirme «Recuerda que...» para añadir uno.';
            const answer = reply.length > 1950 ? reply.slice(0, 1900) + '\nConsulta todos los recuerdos en Personalizar.' : reply;
            pushMessage(state, 'assistant', answer);
            return { reply: answer };
        }

        // Las preguntas sobre identidades, preferencias y recuerdos verificables
        // se contestan a partir de la información real, sin depender del LLM.
        const knownAnswer = answerJKKnownQuestion(text, state, profile);
        if (knownAnswer !== null) {
            pushMessage(state, 'assistant', knownAnswer);
            return { reply: knownAnswer };
        }

        learnJKPreferences(state, text);
        return { reply: '' };
    });
}

export async function saveJKAssistantMessage(content) {
    if (!cleanJKText(content, 2000)) throw new Error('JK no generó texto.');
    return updateState(state => pushMessage(state, 'assistant', content));
}

export async function getJKProfileContext() {
    const profile = (await db.settings.get('profile'))?.value ?? {};
    return {
        name: cleanJKText(profile.name, 60),
        color: /^#[\da-f]{6}$/i.test(profile.favoriteColor ?? '') ? profile.favoriteColor : '',
    };
}

// Recuperación acotada: memorias relevantes antes de notas recientes.
export function selectJKMemories(memories, query, maxChars = 650) {
    const words = new Set(equivalent(query).match(/[\p{L}\p{N}]{3,}/gu) || []);
    const score = memory => {
        const memoryWords = equivalent(memory.text).match(/[\p{L}\p{N}]{3,}/gu) || [];
        const matches = [...new Set(memoryWords)].filter(word => words.has(word)).length;
        return matches * 10 + (memory.kind === 'note' ? 0 : 5);
    };
    const ranked = [...memories].reverse().sort((a, b) => score(b) - score(a));
    const lines = [];
    let remaining = maxChars;
    for (const memory of ranked) {
        const label = memory.kind === 'name' ? 'Nombre preferido' : memory.kind === 'color' ? 'Color favorito' : 'Recuerdo';
        const line = label + ': ' + cleanJKText(memory.text, 180).replace(/\s+/g, ' ');
        if (line.length + 1 > remaining) continue;
        lines.push(line);
        remaining -= line.length + 1;
    }
    return lines.join('\n');
}

export async function saveJKActionExchange(userText, assistantText) {
    return updateState(state => {
        if (cleanJKText(userText)) pushMessage(state, 'user', userText, 'action');
        if (cleanJKText(assistantText, 2000)) pushMessage(state, 'assistant', assistantText, 'action');
    });
}

// English conversation beta never invokes app tools or learns preferences automatically.
export async function saveJKEnglishMessage(role,content) {
    if(!['user','assistant'].includes(role)||!cleanJKText(content,role==='user'?MAX_JK_INPUT:2000))return;
    return updateState(state=>pushMessage(state,role,content,'english'));
}
