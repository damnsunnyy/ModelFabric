import pptxgen from 'pptxgenjs';
export function downloadText(name: string, text: string, type = 'text/markdown') {
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
}
export function printDocument(title: string, content: string) {
  const w = window.open('', '_blank'); if (!w) return;
  const escaped = content.replace(/[&<>]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]!));
  w.document.write(`<!doctype html><html><head><title>${title}</title><style>body{font:15px/1.65 system-ui;max-width:850px;margin:48px auto;padding:0 28px;color:#18202d}pre{white-space:pre-wrap;font:inherit}</style></head><body><h1>${title}</h1><pre>${escaped}</pre><script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}
export async function downloadPptx(title: string, content: string) {
  const pptx = new pptxgen(); pptx.layout = 'LAYOUT_WIDE'; pptx.author = 'ModelFabric'; pptx.subject = 'Generated with ModelFabric';
  const chunks = content.split(/\n(?=#{1,2}\s)/).filter(Boolean).slice(0, 18);
  for (let i=0;i<chunks.length;i++) {
    const slide = pptx.addSlide(); const lines = chunks[i].split('\n').filter(Boolean);
    const heading = (lines.shift() || title).replace(/^#+\s*/, '');
    slide.background = { color: '0B1220' };
    slide.addText(heading, { x:.65,y:.55,w:12,h:.75,fontFace:'Aptos Display',fontSize:26,bold:true,color:'F4F7FB',margin:0 });
    slide.addShape(pptx.ShapeType.line,{x:.65,y:1.48,w:1.1,h:0,line:{color:'60D6C5',width:2}});
    const body = lines.map(x=>x.replace(/^[-*]\s*/, '• ').replace(/^\d+\.\s*/, '• ')).join('\n');
    slide.addText(body || ' ', { x:.75,y:1.85,w:11.7,h:4.9,fontFace:'Aptos',fontSize:18,color:'D3DCEB',breakLine:false,fit:'shrink',valign:'top',paraSpaceAfterPt:12,margin:.08 });
    slide.addText(`${i+1} / ${chunks.length}`,{x:11.8,y:7.05,w:.8,h:.2,fontSize:9,color:'8492A8',align:'right'});
  }
  await pptx.writeFile({ fileName: title.toLowerCase().replace(/[^a-z0-9]+/g,'-') + '.pptx' });
}