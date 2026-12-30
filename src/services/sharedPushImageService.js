// Limit JPEG attachments used by shared moments to leave headroom under the FCM 1 MB limit.
export async function compressSharedPushImage(blob) {
    if (!(blob instanceof Blob) || blob.type !== 'image/jpeg') throw new Error('Fotografía JPEG inválida.');
    if (blob.size <= 900000) return blob;
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        await new Promise((resolve,reject)=>{
            image.onload=resolve;
            image.onerror=()=>reject(new Error('No se pudo leer la foto.'));
            image.src=url;
        });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if(!ctx)throw Error('No se pudo optimizar la foto.');
        for(const max of [1600,1400,1200,960,720]){
            const scale = Math.min(1,max/Math.max(image.width,image.height));
            canvas.width=Math.max(1,Math.round(image.width*scale));
            canvas.height=Math.max(1,Math.round(image.height*scale));
            ctx.drawImage(image,0,0,canvas.width,canvas.height);
            for(const quality of [.82,.72,.60]){
                const candidate=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
                if(candidate && candidate.size>0 && candidate.size<=900000)return candidate;
            }
        }
        throw Error('No se pudo reducir la foto para enviarla.');
    } finally {URL.revokeObjectURL(url);}
}
