'use strict';
// Ficha de um projeto de tour: situação, datas, backup, planilha, links, pastas, histórico
// e a ligação com o plano de voo e a lista de locais do mesmo empreendimento.
// Cada projeto é um arquivo em Documentos\Asa\Controle (pasta:"controle").
const $=id=>document.getElementById(id);
const TIPOS={atualizacao:'Atualização',observacao:'Observação'};
let C=null,ARQ='',PLANOS=[],LOCAIS=[];

const novoControle=(nome,cliente)=>({name:nome||'Novo projeto',cliente:cliente||'',status:'andamento',inicio:hojeISO(),fim:'',
  backup:{feito:false,data:''},planilha:false,links:[],pasta:'',pastaBackup:'',plano:'',locais:'',hist:[]});
function completar(d){const b=novoControle(d.name,d.cliente);for(const k of Object.keys(b))if(d[k]==null)d[k]=b[k];if(!d.backup||typeof d.backup!=='object')d.backup={feito:false,data:''};return d}
const dataBR=iso=>iso?`${iso.slice(8,10)}/${iso.slice(5,7)}/${iso.slice(0,4)}`:'';
const norm=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').trim().toLowerCase();

/* ---------- gravar, desfazer e refazer ---------- */
const GRAV=(()=>{
  let atual='',t=null,gravando=false,pend=null;const U=[],R=[];
  const texto=()=>JSON.stringify({app:'asa',tipo:'controle',versao:1,controle:C});
  function mudou(){
    const tx=texto();if(tx===atual)return;
    if(atual){U.push(atual);if(U.length>150)U.shift();R.length=0}
    atual=tx;pend=tx;clearTimeout(t);t=setTimeout(gravar,600);marcar('Salvando…');
  }
  async function gravar(){
    if(!pend||gravando)return;gravando=true;const tx=pend;pend=null;
    try{
      ARQ=await ASA.chamar('proj.gravar',{pasta:'controle',arquivo:ARQ,texto:tx,nome:C.name});
      localStorage.setItem('asa.controle',JSON.stringify({arquivo:ARQ,texto:tx}));
      const h=new Date();marcar(`Salvo às ${String(h.getHours()).padStart(2,'0')}:${String(h.getMinutes()).padStart(2,'0')}`);
    }catch(e){marcar('Não salvou: '+e.message,true);pend=pend||tx}
    finally{gravando=false;if(pend){clearTimeout(t);t=setTimeout(gravar,300)}}
  }
  async function agora(){clearTimeout(t);await gravar()}
  function aplicar(tx){C=completar(JSON.parse(tx).controle);atual=tx;pend=tx;clearTimeout(t);t=setTimeout(gravar,600);desenhar()}
  const desfazer=()=>{if(!U.length){aviso('Nada para desfazer.',{ms:2000});return}R.push(atual);aplicar(U.pop())};
  const refazer=()=>{if(!R.length){aviso('Nada para refazer.',{ms:2000});return}U.push(atual);aplicar(R.pop())};
  const ligar=novo=>{atual=novo?'':texto();if(novo)mudou()};
  return{mudou,agora,desfazer,refazer,ligar};
})();
function marcar(s,erro){const el=document.querySelector('.asabar .salvo');if(el){el.textContent=s;el.classList.toggle('erro',!!erro)}
  const n=document.querySelector('.asabar .nome');if(n)n.textContent=C.name||'Sem nome';document.title=(C.name||'Projeto')+' · Asa'}

/* ---------- barra do Asa e atalhos ---------- */
function barra(){
  const b=document.createElement('div');b.className='asabar';
  b.innerHTML=`<button type="button" class="voltar" id="asaVoltar" title="Voltar à tela inicial">← Início</button>
    <span class="marca"><img src="asa.svg" alt="Asa"></span><span class="sep"></span>
    <span class="ferr">Projeto</span><span class="nome"></span><span class="salvo"></span><span class="sp"></span>
    <button type="button" class="tres" id="asaMais" aria-label="Mais opções" aria-haspopup="menu" title="Mais opções (Ctrl+Z desfaz)">⋯</button>`;
  document.body.prepend(b);
  $('asaVoltar').onclick=async()=>{await GRAV.agora();location.href='index.html'};
  menuAsa($('asaMais'),[['Pasta do empreendimento (PDF, Word, vídeos)',()=>ASA.chamar('pasta.projeto',{nome:C.name})]]);
}
const ehCampo=el=>el&&(el.isContentEditable||/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)&&!/^(checkbox|radio|range|button)$/.test(el.type||''));
window.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey)return;
  const k=e.key.toLowerCase();
  if(k==='s'){e.preventDefault();GRAV.agora()}
  else if((k==='z'||k==='y')&&!ehCampo(document.activeElement)){e.preventDefault();(k==='y'||e.shiftKey)?GRAV.refazer():GRAV.desfazer()}
},true);

/* ---------- desenho ---------- */
function desenhar(){
  $('nome').value=C.name;$('cliente').value=C.cliente;
  $('status').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.s===C.status));
  $('inicio').value=C.inicio||'';$('fim').value=C.fim||'';$('campoFim').hidden=C.status!=='finalizado';
  $('backup').checked=!!C.backup.feito;$('backupData').hidden=!C.backup.feito;$('backupDia').value=C.backup.data||'';
  $('planilha').checked=!!C.planilha;
  desenharLigacoes();desenharLinks();desenharPastas();desenharHist();marcar(document.querySelector('.asabar .salvo').textContent);
}

// campos simples: gravam a cada mudança
$('nome').addEventListener('input',e=>{C.name=e.target.value.trim()||'Sem nome';GRAV.mudou();desenharLigacoes()});
$('nome').addEventListener('change',()=>ASA.chamar('contexto',{nome:C.name}).catch(()=>{}));
$('cliente').addEventListener('input',e=>{C.cliente=e.target.value.trim();GRAV.mudou()});
$('status').addEventListener('click',e=>{
  const s=e.target.dataset.s;if(!s||s===C.status)return;
  C.status=s;if(s==='finalizado'&&!C.fim)C.fim=hojeISO();
  GRAV.mudou();desenhar();
});
$('inicio').addEventListener('change',e=>{C.inicio=e.target.value;GRAV.mudou()});
$('fim').addEventListener('change',e=>{C.fim=e.target.value;GRAV.mudou()});
$('backup').addEventListener('change',e=>{C.backup.feito=e.target.checked;if(C.backup.feito&&!C.backup.data)C.backup.data=hojeISO();GRAV.mudou();desenhar()});
$('backupDia').addEventListener('change',e=>{C.backup.data=e.target.value;GRAV.mudou()});
$('planilha').addEventListener('change',e=>{C.planilha=e.target.checked;GRAV.mudou()});

/* ---------- plano de voo e locais próximos ---------- */
// liga pelo arquivo escolhido; se não houver (ou sumiu), pelo mesmo nome do empreendimento
function ligado(lista,arq){return lista.find(x=>x.arquivo===arq)||lista.find(x=>norm(x.nome)===norm(C.name))||null}
function nomeDe(r){try{const j=JSON.parse(r.texto);const d=j.projeto||j.locais||j;return{arquivo:r.arquivo,nome:d.name||r.arquivo.replace(/\.asa$/,''),d}}catch(e){return{arquivo:r.arquivo,nome:r.arquivo.replace(/\.asa$/,''),d:{}}}}
async function carregarListas(){
  try{PLANOS=(await ASA.chamar('proj.listar')).map(nomeDe).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'))}catch(e){PLANOS=[]}
  try{LOCAIS=(await ASA.chamar('proj.listar',{pasta:'locais'})).map(nomeDe).sort((a,b)=>a.nome.localeCompare(b.nome,'pt'))}catch(e){LOCAIS=[]}
}
function desenharLigacoes(){
  const linha=(el,rot,lista,arq,tipo)=>{
    const x=ligado(lista,arq),auto=x&&x.arquivo!==arq;
    const opts=`<option value="">${x?'Trocar…':'Escolher…'}</option>`+lista.map(l=>`<option value="${escH(l.arquivo)}">${escH(l.nome)}</option>`).join('');
    el.innerHTML=`<span class="rot">${rot}</span><span class="info">${x?`${escH(x.nome)}${auto?'<small>ligado pelo nome do empreendimento</small>':''}`:'<small>Nenhum ligado</small>'}</span>
      <span class="acts">${x?`<button type="button" data-a="abrir">Abrir</button>`:`<button type="button" data-a="criar">Criar</button>`}
      ${lista.length?`<select data-a="trocar" aria-label="Escolher ${rot.toLowerCase()}">${opts}</select>`:''}
      ${arq?`<button type="button" class="sec" data-a="soltar" title="Desfazer a ligação (o ${tipo} continua existindo)">Desligar</button>`:''}</span>`;
  };
  linha($('ligaPlano'),'Plano de voo',PLANOS,C.plano,'plano');
  linha($('ligaLocais'),'Locais próximos',LOCAIS,C.locais,'lista');
}
async function irPara(pagina){await GRAV.agora();localStorage.setItem('asa.voltar','controle.html');location.href=pagina}
function ligarAcoes(el,campo,lista,abrir,criar){
  el.addEventListener('click',async e=>{
    const a=e.target.dataset.a;
    if(a==='abrir'){const x=ligado(lista(),C[campo]);if(x)abrir(x)}
    if(a==='criar')criar();
    if(a==='soltar'){C[campo]='';GRAV.mudou();desenharLigacoes()}
  });
  el.addEventListener('change',e=>{if(e.target.dataset.a==='trocar'&&e.target.value){C[campo]=e.target.value;GRAV.mudou();desenharLigacoes()}});
}
ligarAcoes($('ligaPlano'),'plano',()=>PLANOS,async x=>{
  try{const texto=await ASA.chamar('proj.ler',{arquivo:x.arquivo});localStorage.setItem('asa.abrir',JSON.stringify({arquivo:x.arquivo,texto}));irPara('gerador.html')}
  catch(e){aviso('Não consegui abrir o plano: '+e.message,{tipo:'erro'})}
},()=>{localStorage.setItem('asa.abrir',JSON.stringify({novo:true,tipo:'foto',nome:C.name,modelo:null}));irPara('gerador.html')});
ligarAcoes($('ligaLocais'),'locais',()=>LOCAIS,async x=>{
  try{const texto=await ASA.chamar('proj.ler',{pasta:'locais',arquivo:x.arquivo});localStorage.setItem('asa.locais',JSON.stringify({arquivo:x.arquivo,texto}));irPara('locais.html')}
  catch(e){aviso('Não consegui abrir a lista: '+e.message,{tipo:'erro'})}
},()=>{
  // a lista nova já vem com o terreno do plano ligado, se ele tiver
  const p=ligado(PLANOS,C.plano),d=p&&p.d;
  const ter=d&&d.lat!=null&&isFinite(d.lat)&&isFinite(d.lon)?{lat:+d.lat,lon:+d.lon,addr:d.addr||'',name:p.nome}:null;
  localStorage.setItem('asa.locais',JSON.stringify({novo:true,nome:C.name,plano:ter}));irPara('locais.html');
});

/* ---------- links do tour ---------- */
function desenharLinks(){
  $('links').innerHTML=C.links.length?C.links.map((l,i)=>`<div class="lk" data-i="${i}">
      <input type="text" data-f="nome" value="${escH(l.nome)}" placeholder="Nome (ex.: Tour principal)" aria-label="Nome do link">
      <input type="url" data-f="url" value="${escH(l.url)}" placeholder="https://…" aria-label="Endereço do link">
      <button type="button" class="sec" data-a="abrir" ${l.url?'':'disabled'}>Abrir</button>
      <button type="button" class="sec" data-a="copiar" ${l.url?'':'disabled'}>Copiar</button>
      <button type="button" class="x" data-a="del" aria-label="Tirar o link" title="Tirar o link">×</button></div>`).join('')
    :'<p class="vazio">Nenhum link ainda.</p>';
}
$('addLink').addEventListener('click',()=>{C.links.push({nome:C.links.length?'':'Tour principal',url:''});GRAV.mudou();desenharLinks();const ins=$('links').querySelectorAll('.lk input[data-f=url]');ins[ins.length-1].focus()});
$('links').addEventListener('input',e=>{
  const r=e.target.closest('.lk'),f=e.target.dataset.f;if(!r||!f)return;
  const l=C.links[+r.dataset.i];l[f]=e.target.value.trim();GRAV.mudou();
  if(f==='url')r.querySelectorAll('[data-a=abrir],[data-a=copiar]').forEach(b=>b.disabled=!l.url);
});
$('links').addEventListener('click',async e=>{
  const a=e.target.dataset.a,r=e.target.closest('.lk');if(!a||!r)return;
  const i=+r.dataset.i,l=C.links[i];
  if(a==='abrir')ASA.chamar('abrir',{caminho:/^https?:\/\//i.test(l.url)?l.url:'https://'+l.url});
  if(a==='copiar'){try{await navigator.clipboard.writeText(l.url);aviso('Link copiado.',{ms:2000})}catch(er){aviso('Não consegui copiar o link.',{tipo:'erro'})}}
  if(a==='del'){C.links.splice(i,1);GRAV.mudou();desenharLinks()}
});

/* ---------- pastas ---------- */
async function desenharPastas(){
  const um=async(el,campo,rot)=>{
    const c=C[campo],ex=c?await ASA.chamar('pasta.existe',{caminho:c}).catch(()=>true):true;
    el.innerHTML=`<div class="t">${rot}</div><div class="l"><span class="c${c?'':' nada'}" title="${escH(c)}">${c?escH(c):'Nenhuma pasta escolhida'}</span>
      <button type="button" class="sec" data-a="escolher">Escolher…</button>${c?'<button type="button" class="sec" data-a="abrir">Abrir</button><button type="button" class="sec" data-a="tirar" title="Esquecer esta pasta (ela continua no disco)">×</button>':''}</div>
      ${c&&!ex?'<div class="falta">Essa pasta não foi encontrada (disco desligado, ou foi movida ou renomeada).</div>':''}`;
  };
  await um($('pastaProj'),'pasta','Pasta do projeto');await um($('pastaBkp'),'pastaBackup','Pasta do backup');
}
function ligarPasta(el,campo,titulo){
  el.addEventListener('click',async e=>{
    const a=e.target.dataset.a;if(!a)return;
    if(a==='escolher'){
      const ini=C[campo]||(campo==='pastaBackup'&&C.pasta?C.pasta:'');
      const p=await ASA.chamar('pasta.escolher',{inicial:ini,titulo}).catch(er=>{aviso('Não consegui abrir a escolha de pasta: '+er.message,{tipo:'erro'});return ''});
      if(p){C[campo]=p;GRAV.mudou();desenharPastas()}
    }
    if(a==='abrir')ASA.chamar('abrir',{caminho:C[campo]});
    if(a==='tirar'){C[campo]='';GRAV.mudou();desenharPastas()}
  });
}
ligarPasta($('pastaProj'),'pasta','Escolha a pasta do projeto');
ligarPasta($('pastaBkp'),'pastaBackup','Escolha a pasta do backup do projeto');

/* ---------- histórico ---------- */
function desenharHist(){
  const l=C.hist.map((h,i)=>({h,i})).sort((a,b)=>(b.h.data||'').localeCompare(a.h.data||'')||b.i-a.i);
  $('hist').innerHTML=l.length?l.map(({h,i})=>`<div class="hi"><span class="d">${dataBR(h.data)}</span><span class="tp ${h.tipo==='observacao'?'observacao':'atualizacao'}">${TIPOS[h.tipo]||TIPOS.atualizacao}</span>
      <span class="tx">${escH(h.texto)}</span><button type="button" class="x" data-i="${i}" aria-label="Apagar esta entrada" title="Apagar">×</button></div>`).join('')
    :'<p class="vazio">Nenhuma entrada ainda.</p>';
}
function addHist(){
  const texto=$('hTexto').value.trim();if(!texto){$('hTexto').focus();return}
  C.hist.push({data:$('hData').value||hojeISO(),tipo:$('hTipo').value,texto});
  $('hTexto').value='';$('hData').value=hojeISO();GRAV.mudou();desenharHist();$('hTexto').focus();
}
$('hAdd').addEventListener('click',addHist);
$('hTexto').addEventListener('keydown',e=>{if(e.key==='Enter')addHist()});
$('hist').addEventListener('click',e=>{const i=e.target.dataset.i;if(i==null)return;C.hist.splice(+i,1);GRAV.mudou();desenharHist();aviso('Entrada apagada.',{ms:5000,acoes:[['Desfazer',()=>GRAV.desfazer()]]})});

/* ---------- início ---------- */
(async function(){
  barra();
  if(!ASA.noApp){document.body.insertAdjacentHTML('beforeend','<p class="vazio" style="padding:30px">Abra pelo Asa.exe.</p>');return}
  let abrir=null;try{abrir=JSON.parse(localStorage.getItem('asa.controle')||'null')}catch(e){}
  if(!abrir){location.href='index.html';return}
  let novo=false;
  if(abrir.novo){C=novoControle(abrir.nome,abrir.cliente);novo=true}
  else{ARQ=abrir.arquivo||'';try{C=completar(JSON.parse(abrir.texto).controle)}catch(e){C=novoControle()}}
  await carregarListas();
  // as construtoras já usadas, para completar o campo
  try{const cs=(await ASA.chamar('proj.listar',{pasta:'controle'})).map(r=>{try{return JSON.parse(r.texto).controle.cliente}catch(e){return''}}).filter(Boolean);
    $('clientes').innerHTML=[...new Set(cs)].sort((a,b)=>a.localeCompare(b,'pt')).map(c=>`<option value="${escH(c)}">`).join('')}catch(e){}
  $('hData').value=hojeISO();
  $('pg').hidden=false;
  desenhar();GRAV.ligar(novo);marcar(novo?'Salvando…':'');
  ASA.chamar('contexto',{nome:C.name}).catch(()=>{});
  if(novo)setTimeout(()=>$('cliente').value?$('inicio').focus():$('cliente').focus(),50);
})();
