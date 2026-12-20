// A small transit poster drawn entirely in SVG. All motion is optional in CSS.
export function NightRide() {
  return <svg className="night-ride" viewBox="0 0 800 390" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1">
        <stop stopColor="#102544" stopOpacity="0"/><stop offset=".62" stopColor="#355d98"/><stop offset="1" stopColor="#84a9d2"/>
      </linearGradient>
      <linearGradient id="glass" x2=".7" y2="1">
        <stop stopColor="#467499"/><stop offset="1" stopColor="#0d2949"/>
      </linearGradient>
      <linearGradient id="beam"><stop stopColor="#fff4b6" stopOpacity=".55"/><stop offset="1" stopColor="#ffefae" stopOpacity="0"/></linearGradient>
      <radialGradient id="light"><stop stopColor="#ffd38e" stopOpacity=".66"/><stop offset="1" stopColor="#ffc761" stopOpacity="0"/></radialGradient>
      <g id="tree">
        <path d="M-3 0h6v-28h-6zM0-103l-18 42h8l-16 28h12l-17 21h62L14-33h12L10-61h8z" fill="#102744"/>
        <path d="M0-103l-18 42 18-12 18 12zM-10-61l-16 28 15-10 7-12zM-14-33l-17 21 18-8 6-10z" fill="#9ec7ee"/>
      </g>
      <g id="wheel">
        <circle r="27" fill="#09182e"/><circle r="19" fill="#283e5b"/><circle r="14" fill="#b4c7da"/>
        <circle r="9" fill="#445c73"/><circle r="4" fill="#deeafa"/>
      </g>
      <g id="lamp">
        <path d="M0 0v-155q0-15 15-15h30" fill="none" stroke="#132846" strokeWidth="5"/>
        <path d="M21-168h35l-7-7H29z" fill="#132846"/>
        <circle cx="38" cy="-166" r="47" fill="url(#light)"/>
        <path d="M25-165h27" stroke="#ffecb2" strokeLinecap="round" strokeWidth="5"/>
      </g>
      <pattern id="windows" width="24" height="23" patternUnits="userSpaceOnUse">
        <rect x="5" y="3" width="10" height="14" rx="1" fill="#648abd"/>
        <path d="M5 4h10v4H5z" fill="#acc4de"/>
      </pattern>
    </defs>
    <rect width="800" height="343" fill="url(#sky)"/>
    <circle cx="619" cy="94" r="78" fill="url(#light)" opacity=".6"/>
    <circle cx="619" cy="94" r="40" fill="#fff0c1"/>
    {Array.from({length:58},(_,i)=><circle key={i} className="flake" style={{animationDelay: -i*.57+'s',animationDuration:(5+i%7)+'s'}} cx={(i*89)%798} cy={i*67%246} r={i%5===0?2:1.15} fill="#fff" opacity=".65"/>)}
    <path d="M0 164l140-20 118 38 178-58 60 20 84-12 100 38 120-40v140H0" fill="#456c9d"/>
    {[[0,145,94],[87,171,64],[168,114,102],[274,148,88],[361,177,83],[422,149,95],[518,167,79],[591,183,100],[685,142,120]].map(([x,y,w],i)=>
      <g key={x}><rect x={x} y={y} width={w} height="145" fill="#284974"/><rect x={x+8} y={y+7} width={w-18} height="78" fill="url(#windows)"/>
      <path d={`M${x} ${y}h${w}`} stroke="#a6c7e7" strokeWidth="4"/><rect x={x+13} y={y+18+i%3*22} width="9" height="13" fill="#ffcf8d"/></g>)}
    <g transform="translate(476 74)">
      <path d="M-34 163V30L0 2l34 28v133M-16 4V-8h32V4" fill="#223e66"/>
      <path d="M-41 32L0 -3l41 35M0-9v-27" stroke="#bfdaee" strokeWidth="4" fill="none"/>
      <circle cy="50" r="17" fill="#ffdd9e"/><path d="M0 38v12l8 6" fill="none" stroke="#162c45" strokeWidth="3"/>
      <path d="M-18 83h36v53h-36z" fill="url(#windows)"/>
    </g>
    <path d="M0 245Q160 181 369 246T800 216V325H0Z" fill="#94b6db"/>
    <path d="M0 248L800 236V322H0Z" fill="#d8e9f4"/>
    {[[8,283,1.7],[94,269,1.26],[142,268,.95],[213,260,.68],[543,248,.7],[582,247,1.14],[683,262,1.25],[793,260,1.88]].map(([x,y,s])=><use key={x} href="#tree" transform={`translate(${x} ${y}) scale(${s})`}/>)}
    <use href="#lamp" transform="translate(137 286) scale(1.22)"/><use href="#lamp" transform="translate(735 268) scale(-1.1 1.1)"/>
    <path d="M0 289l800-27v128H0z" fill="#142a48"/>
    <path d="M0 291l800-28" stroke="#6b91b2" strokeWidth="6"/>
    <path className="road-mark" d="M0 360L800 332" stroke="#a2bdd7" strokeWidth="5" strokeDasharray="74 72"/>
    <path d="M0 382l800-28v36H0z" fill="#0c203a"/>
    <g transform="translate(81 298)">
      <path d="M0 0v-111" stroke="#314362" strokeWidth="7"/>
      <rect x="-27" y="-142" width="54" height="67" rx="7" fill="#fff3ce"/>
      <rect x="-23" y="-138" width="46" height="59" rx="5" fill="#16324f"/>
      <text x="0" y="-119" fontSize="11" textAnchor="middle" fontWeight="800" fill="#fff">GATE</text>
      <text x="0" y="-88" fontSize="32" textAnchor="middle" fill="#ffbc69" fontWeight="900">2</text>
    </g>
    <g className="shuttle">
      <ellipse cx="395" cy="327" rx="224" ry="12" fill="#09192f"/>
      <path d="M182 308l-2-115q0-24 22-26l307-16q44-2 76 8l30 7q16 4 20 25l12 72v43l-102 15z" fill="#ffac51"/>
      <path d="M181 192q0-23 21-25l307-16q39-4 89 11l28 11-81-6-364 31" fill="#ffe6b7"/>
      <path d="M193 187l334-16 12 81-346 8z" fill="#102843"/>
      {[0,1,2,3,4,5].map(i=><g key={i} transform={`translate(${201+47*i} ${194-2.1*i})`}>
        <rect width="40" height="54" fill="url(#glass)" rx="4"/>
        <path d="M1 4h38" stroke="#ffd79b" strokeWidth="4"/>
        <path d="M30 8L7 48M39 12L18 49" stroke="#9eddf9" strokeWidth="5" opacity=".15"/>
        {i!==2&&<path d="M8 54q0-15 8-16a9 9 0 1 1 11 0q8 3 9 16" fill="#142b48"/>}
      </g>)}
      <path d="M183 287l351-6v28l-351 2z" fill="#ed703f"/>
      <path d="M186 302l350-4" stroke="#ffa35c" strokeWidth="3"/>
      <rect x="483" y="178" width="48" height="129" rx="5" fill="#102743"/>
      <path d="M489 185h15v109h-15zM510 184h15v110h-15z" fill="url(#glass)"/>
      <path d="M539 171q42-6 80 4 12 3 14 24l10 64-101 4z" fill="#0d2039"/>
      <path d="M548 197l78 2 9 54-83 2z" fill="url(#glass)"/>
      <path d="M575 198l-18 55m44-55-19 57" stroke="#c9e3fc" strokeWidth="9" opacity=".18"/>
      <text x="585" y="190" textAnchor="middle" fill="#ffc86a" fontWeight="700" fontFamily="monospace" fontSize="11">04 METRO</text>
      <path d="M540 267l107-4v44l-104 11z" fill="#ff9748"/>
      <path d="M542 301l106-10v12l-104 13z" fill="#162e4a"/>
      <path d="M559 280l17-1m50-4 13-1" stroke="#fff9d3" strokeWidth="8" strokeLinecap="round"/>
      <path d="M582 285l36-2m-35 8 36-2" stroke="#6f3725" strokeWidth="3"/>
      <path d="M634 271l164-4v58l-164-45z" fill="url(#beam)"/>
      <circle cx="635" cy="275" r="31" fill="url(#light)"/>
      <path d="M176 309h358" stroke="#0d1e37" strokeWidth="8"/>
      <use href="#wheel" x="251" y="308"/><use href="#wheel" x="446" y="308"/>
      <text x="307" y="281" fill="#102644" fontSize="21" fontWeight="800" letterSpacing="-1">AfterFest</text>
      <path d="M193 276h-8" stroke="#ffe7b5" strokeWidth="10"/>
    </g>
  </svg>
}
