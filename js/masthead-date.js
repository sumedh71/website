// Fills today's date into the About me masthead.
{
const d=new Date(), t=document.getElementById('today');
t.dateTime=d.toISOString().slice(0,10);
// spelled out by hand: loading the browser's date formatter holds up a phone's first paint
const days='Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' '), months='January February March April May June July August September October November December'.split(' ');
t.textContent=`${days[d.getDay()]}, ${months[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
}
