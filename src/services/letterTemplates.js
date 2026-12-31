import { uiT } from './i18n';
export const letterTemplates = [
    {
        id: 'romantic',
        name: uiT('Romántica'),
        paper: '#fff1f5',
        ink: '#71354e',
        accent: '#db7093',
        envelope: '#d88ca6'
    },
    {
        id: 'classic',
        name: uiT('Clásica'),
        paper: '#fff8e7',
        ink: '#59432c',
        accent: '#b38b59',
        envelope: '#c9aa7d'
    },
    {
        id: 'lavender',
        name: uiT('Lavanda'),
        paper: '#f3efff',
        ink: '#514276',
        accent: '#9380ce',
        envelope: '#a99bd5'
    },
    {
        id: 'nature',
        name: uiT('Naturaleza'),
        paper: '#eff7ec',
        ink: '#38543b',
        accent: '#719c73',
        envelope: '#93b590'
    },
    {
        id: 'night',
        name: uiT('Medianoche'),
        paper: '#202b40',
        ink: '#e4eafa',
        accent: '#9eb5e0',
        envelope: '#415574'
    },
    {
        id: 'minimal',
        name: uiT('Minimalista'),
        paper: '#ffffff',
        ink: '#343434',
        accent: '#929292',
        envelope: '#d4d4d4'
    }
];

export function getLetterTemplate(id) {
    return letterTemplates.find(
        template => template.id === id
    ) || letterTemplates[0];
}