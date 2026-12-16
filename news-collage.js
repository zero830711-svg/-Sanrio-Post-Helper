// Use downloaded originals; contain each image without cropping or changing it.
async function newsCollageFiles(files,size=4,compact=false){
 const all=size==='all',stack=size===2;
 if(!files.length)return [];
 size=all?files.length:stack?2:size===6?6:4;
 const output=[];
 for(let start=0;start<files.length;start+=size){
  const group=files.slice(start,start+size);if(group.length===1){output.push(group[0]);continue;}
  const canvas=document.createElement('canvas');canvas.width=1600;
  if(stack||compact)await newsDrawCompactCollage(canvas,group,stack,compact);
  else{
   const columns=all?Math.ceil(Math.sqrt(group.length)):2;
   const cell=canvas.width/columns;
   canvas.height=Math.ceil(Math.ceil(group.length/columns)*cell);
   const ctx=canvas.getContext('2d');if(!ctx)throw new Error('画像をまとめられませんでした。');
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
   for(let i=0;i<group.length;i++){
    const url=URL.createObjectURL(group[i]);const img=new Image();
    try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(new Error('写真を読み込めませんでした。'));img.src=url;});
     const scale=Math.min((cell-16)/img.naturalWidth,(cell-16)/img.naturalHeight);
     const width=img.naturalWidth*scale,height=img.naturalHeight*scale;
     ctx.drawImage(img,(i%columns)*cell+(cell-width)/2,Math.floor(i/columns)*cell+(cell-height)/2,width,height);
    }finally{URL.revokeObjectURL(url);}
   }
  }
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('PNGを作れませんでした。')),'image/png'));
  output.push(new File([blob],'news-collage-'+(Math.floor(start/size)+1)+'.png',{type:'image/png'}));canvas.width=canvas.height=0;
 }
 return output;
}


// Match heights within each row while preserving every photo's aspect ratio.
async function newsDrawCompactCollage(canvas,files,stack=false,compact=false){
 const photos=await Promise.all(files.map(async file=>{
  const url=URL.createObjectURL(file),image=new Image();
  try{image.src=url;await image.decode();return image;}finally{URL.revokeObjectURL(url);}
 }));
 const rows=[],gap=stack?(compact?0:6):12;
 for(let i=0;i<photos.length;){
  const count=stack||(i===0&&photos.length%2)?1:2;
  const images=photos.slice(i,i+count);
  const ratio=images.reduce((sum,image)=>sum+image.naturalWidth/image.naturalHeight,0);
  rows.push({images,height:(1600-gap*(count+1))/ratio});
  i+=count;
 }
 const height=rows.reduce((sum,row)=>sum+row.height,gap*(rows.length+1));
 const scale=Math.min(1,2400/height);
 canvas.width=Math.ceil(1600*scale);
 canvas.height=Math.ceil(height*scale);
 const ctx=canvas.getContext('2d');
 if(!ctx)throw new Error('画像をまとめられませんでした。');
 ctx.fillStyle='#fff';
 ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.scale(scale,scale);
 let y=gap;
 for(const row of rows){
  let x=gap;
  for(const image of row.images){
   const width=row.height*image.naturalWidth/image.naturalHeight;
   ctx.drawImage(image,x,y,width,row.height);
   x+=width+gap;
  }
  y+=row.height+gap;
 }
}
