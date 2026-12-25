// Scripts e marcação da abertura, compartilhados pelo componente da Hoje (Abertura.jsx)
// e pela casca estática que o service worker serve na abertura fria (public/abertura/casca.html,
// gerada por scripts/abertura-casca.mjs). Sem dados de usuário: é igual para qualquer conta.

// No app instalado (barra de status padrão) a página começa abaixo da barra, e a imagem de abertura do iOS ocupa a tela
// inteira: o centro da página fica meia barra abaixo do centro da tela. Corrige antes da primeira pintura.
export const ALINHAR = "try{var d=(screen.height-innerHeight)/2;if(navigator.standalone&&d>0&&d<40)document.documentElement.style.setProperty('--hxab-dy',(-d)+'px')}catch(e){}";

// Vindo da casca, o laço continua de onde estava (sem voltar ao quadro 0): o atraso negativo vale para todas as animações do laço.
export const CONTINUAR = "try{var t=+sessionStorage.getItem('hxab:t0');sessionStorage.removeItem('hxab:t0');var e=Date.now()-t;if(t&&e>0&&e<15000)document.documentElement.style.setProperty('--hxab-t',(-e)+'ms')}catch(e){}";

// Na casca: marca o início do laço e troca para a Hoje real só quando o service worker avisa que a resposta começou a chegar
// (o marcador hxab=<id> recebe a resposta já em trânsito). Sem marcador ou sem service worker: vai à rede depois do 1º quadro.
// Trava: 10 s.
export const ENTREGAR = "(function(){var m=document.querySelector('meta[name=hxab]'),id=m&&m.content,foi=false,sw=navigator.serviceWorker;"
  + "try{sessionStorage.setItem('hxab:t0',String(Date.now()))}catch(e){}"
  + "function ir(){if(foi)return;foi=true;var s=location.search;location.replace(location.pathname+(s?s+'&':'?')+'hxab='+encodeURIComponent(id||'1')+location.hash)}"
  + "if(!id||!sw||!sw.controller){requestAnimationFrame(function(){setTimeout(ir,0)});return}"
  + "sw.addEventListener('message',function(e){if(e.data&&e.data.hxab===id)requestAnimationFrame(ir)});"
  + "if(sw.startMessages)sw.startMessages();sw.controller.postMessage({hxab:id});setTimeout(ir,10000)})()";

// Mesma estrutura do JSX de Abertura.jsx (o teste confere a sequência de classes).
export const MARCACAO = '<div class="hxab-v"></div><div class="hxab-b"></div><div class="hxab-m">'
  + '<i class="hxab-i"></i><i class="hxab-g"></i><i class="hxab-l"></i>'
  + '<span class="hxab-o hxab-o1"><i class="hxab-a"></i><b class="hxab-p"></b></span>'
  + '<span class="hxab-o hxab-o2"><i class="hxab-a"></i><b class="hxab-p"></b></span>'
  + '<span class="hxab-o hxab-o3"><i class="hxab-a"></i><b class="hxab-p"></b></span>'
  + '</div>';
