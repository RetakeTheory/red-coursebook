const paths={
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2',
  sync:'M3 11A9 9 0 0 1 18 5l3 3 M21 3v5h-5 M21 13A9 9 0 0 1 6 19l-3-3 M3 21v-5h5',
  logout:'M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5 M15 7l5 5-5 5M8 12h12',
  layers:'M2.5 8 12 3l9.5 5-9.5 5z M2.5 12l9.5 5 9.5-5 M2.5 16l9.5 5 9.5-5',
  errors:'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z M4 8h16 M9.5 12l5 5m0-5-5 5',
  dots:'M5 12h.1M12 12h.1M19 12h.1',
  forward:'M4 12h16m-6-6 6 6-6 6',
  menu:'M4 6h16 M4 12h16 M4 18h16',
  controls:'M4 7h3 M12 7h8 M4 17h8 M17 17h3 M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0 M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  download:'M12 3v12 M7 10l5 5 5-5 M4 15v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4',
  trail:'M1 20C9 23 17 13 12 11C7 9 6 23 23 7',
  heart:'M20 5a5 5 0 0 0-7 .3L12 6.5l-1.1-1.2A5 5 0 0 0 3.5 12L12 20.2l8.5-8.2a5 5 0 0 0-.5-7z',
  book:'M3 5c3-1 6.5-.5 9 1.2C14.5 4.5 18 4 21 5v13c-3-1-6.5-.5-9 1.2C9.5 17.5 6 17 3 18z M12 6.2v13',
  paper:'M8 3.5h6.1q.8 0 1.4.6l3.4 3.4q.6.6.6 1.4v9.6a2 2 0 0 1-2 2h-10a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2z M14.5 4v3.3q0 1.2 1.2 1.2H19 M9 12h6 M9 16h5',
  bookmark:'M8 3.5h8a2 2 0 0 1 2 2v13.8q0 1.7-1.4.8L12 17l-4.6 3.1q-1.4.9-1.4-.8V5.5a2 2 0 0 1 2-2z M9 9h6',
  study:'M3.5 5.5q4-1.4 8.5 1.5 4.5-2.9 8.5-1.5v12q-4.2-1.2-8.5 1.5-4.3-2.7-8.5-1.5z M12 7v12 M6 9l3 1 M15 10l3-1',
  star:'M11.3 3.8q.7-1.4 1.4 0l2.2 4.5 4.9.7q1.6.2.5 1.3l-3.6 3.5.9 4.9q.2 1.5-1.1.8L12 17.2l-4.5 2.3q-1.3.7-1.1-.8l.9-4.9-3.6-3.5q-1.1-1.1.5-1.3l4.9-.7z',
  pencil:'m5 15-.7 4.7 4.7-.8L19.6 8.4q1.1-1.1 0-2.2l-1.8-1.8q-1.1-1.1-2.2 0z M13.8 6.4l3.8 3.8',
  underline:'M7 4v6a5 5 0 0 0 10 0V4 M5 20h14',
  eye:'M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z M14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z',
  calendar:'M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5',
  device:'M3 5h18v12H3z M8 21h8 M12 17v4',
  monitor:'M3 4.5h18v14H3z M9 21h6 M12 18.5V21',
  sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
  moon:'M20 14.2A8.5 8.5 0 0 1 9.8 4 8.5 8.5 0 1 0 20 14.2z',
  down:'m6 9 6 6 6-6',min:'M4 12h16',maximize:'M5 5h14v14H5z',close:'m6 6 12 12 M18 6 6 18',
  grid:'M3.5 3.5h6v6h-6z M14.5 3.5h6v6h-6z M3.5 14.5h6v6h-6z M14.5 14.5h6v6h-6z',
  progress:'M4 20V13 M10 20V8 M16 20V4 M2 20h18',clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 7v5l3.5 2',
  passkey:'M15 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0 M2 21v-2a6 6 0 0 1 6-5h3 M22 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M19 17v5l2-2-2-2',
  link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5 M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
  right:'m5 12 4.5 4.5L19 7',wrong:'m7 7 10 10 M17 7 7 17',
  correct:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z m-13 0 2.7 2.7 5.8-5.8',
  mistake:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M9 9l6 6 M15 9l-6 6',
  empty:'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',marked:'M4 4h16v16H4z m3.5 8 3 3 6-6',
  current:'M5 5h14v14H5z M9 12h6',left:'m14.5 5-7 7 7 7',next:'m9.5 5 7 7-7 7',
  slash:'m16 3-8 18',send:'m3 10 18-7-7 18-2.8-8.2z M11.2 12.8 20 4',replay:'M4 11a8 8 0 1 1 1.6 6 M4 5v6h6',
  list:'M9 6h11 M9 12h11 M9 18h11 M4 6h.01 M4 12h.01 M4 18h.01',
  multiple:'M8 4h12v13 M4 8h12v13H4z m3 6 2 2 4-4',award:'M16.5 8.5a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z M9 12l-2 8 5-3 5 3-2-8',
  swap:'M3 7h3c4 0 7 10 11 10h4 M18 14l3 3-3 3 M3 17h3c2 0 3-2 4-4 M14 8c1-1 2-1 4-1h3 M18 4l3 3-3 3'
};
const ns='http://www.w3.org/2000/svg';
export function icon(name,extra=''){
  const s=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  s.setAttribute('class','ic '+extra);s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',paths[name]);s.append(p);return s;
}
export const blankPattern=()=>/[（(][\s\u200b\ufeff]*[)）]/gu;
export function questionText(text,{run,blank}={}){
  const fragment=document.createDocumentFragment();
  const empty=blankPattern();
  let prior=0,offset=0,index=0,match;
  function appendText(value){
    if(value)fragment.append(run?run(value,offset):value);
    offset+=value.length;
  }
  while((match=empty.exec(text))!==null){
    appendText(text.slice(prior,match.index));
    if(blank){fragment.append(blank(index++));prior=match.index+match[0].length;continue;}
    const s=document.createElementNS(ns,'svg'),line=document.createElementNS(ns,'line');
    s.setAttribute('class','blank-line');s.setAttribute('viewBox','0 0 60 16');s.setAttribute('preserveAspectRatio','none');
    s.setAttribute('role','img');s.setAttribute('aria-label','填空处');
    line.setAttribute('x1','2');line.setAttribute('x2','58');line.setAttribute('y1','13');line.setAttribute('y2','13');s.append(line);fragment.append(s);
    prior=match.index+match[0].length;
  }
  appendText(text.slice(prior));return fragment;
}
