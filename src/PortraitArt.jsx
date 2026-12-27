import React from 'react'
import { asset } from './runtime'
import { MontyActor } from './MontyActor'

// Stacked instant prints and inked marks around a real example from the library.
function CameraSticker() {
  return (
    <svg
      className="instantCamera"
      viewBox="0 0 210 170"
      aria-hidden="true"
      stroke="var(--ink)"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path
        d="M22 61V39Q22 30 33 30H56L75 8H131Q139 8 142 16L151 30H181Q199 31 199 49V144Q199 156 185 156H26Q9 156 9 141V62Z"
        fill="var(--ink)"
        stroke="#fffdf5"
        strokeWidth="15"
        transform="translate(2 3)"
      />
      <g strokeWidth="4">
        <rect x="27" y="18" width="27" height="17" rx="5" fill="#f74734" />
        <rect x="155" y="18" width="26" height="19" rx="4" fill="#83aaca" />
        <path d="M159 19V24M166 19V24M173 19V24" strokeWidth="2" />
        <path
          d="M18 60V42Q18 29 31 29H59L72 9Q74 5 82 5H125Q132 5 135 11L146 29H177Q193 29 193 44V139Q193 151 181 151H26Q8 151 8 135V51Q8 31 20 31"
          fill="#fff0c9"
        />
        <path d="M8 58H193V130H8Z" fill="#ed4935" />
        <path d="M12 65H190M12 136H189" stroke="#fff" opacity=".6" strokeWidth="3" />
        <path d="M10 111H192V127H10Z" fill="#b82d23" stroke="none" />
        <path d="M79 15H126V38H79Z" fill="#92c3db" />
        <path d="M89 34L100 19M102 34L113 19" stroke="white" strokeWidth="5" />
        <circle cx="42" cy="45" r="6.7" fill="#f74734" strokeWidth="3.6" />
        <path d="M155 45H177" strokeWidth="7" />
        <circle cx="102" cy="98" r="53" fill="#14243a" />
        <circle cx="99" cy="92" r="52" fill="#85b3ce" />
        <circle cx="99" cy="89" r="49" fill="#fff7da" />
        <circle cx="99" cy="89" r="39" fill="#203651" />
        <circle cx="99" cy="89" r="27" fill="#426998" strokeWidth="3" />
        <circle cx="99" cy="89" r="16" fill="#122036" />
        <path d="M115 100A22 22 0 0 1 94 111" stroke="#83b9d0" fill="none" />
        <ellipse
          cx="86"
          cy="76"
          rx="11"
          ry="7"
          transform="rotate(-40 86 76)"
          fill="white"
          stroke="none"
        />
        <circle cx="103" cy="69" r="3.8" fill="white" stroke="none" />
        <path d="M25 79V109M33 79V109M41 79V109" strokeWidth="3" opacity=".8" />
        <circle cx="171" cy="78" r="9" fill="#ffca53" strokeWidth="3" />
        <path d="M165 104H178M165 112H178" strokeWidth="3" />
      </g>
    </svg>
  )
}

export function PortraitArt({ source }) {
  return (
    <div className="portraitArt">
      <svg viewBox="0 0 600 535" className="burstInk" aria-hidden="true">
        <defs>
          <pattern id="inkDots" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle r="1.65" cx="3.5" cy="3.5" fill="#c46918" opacity=".48" />
          </pattern>
          <clipPath id="goldOval">
            <ellipse cx="303" cy="276" rx="247" ry="221" transform="rotate(-18 303 276)" />
          </clipPath>
        </defs>
        <g clipPath="url(#goldOval)">
          <path fill="#ffcf5d" d="M0 0H600V535H0Z" />
          <circle fill="url(#inkDots)" cx="516" cy="392" r="202" />
          <circle fill="url(#inkDots)" cx="92" cy="119" r="133" />
          {Array.from({ length: 17 }, (_, i) => (
            <path
              key={i}
              d="M298 271l-8 -355h76Z"
              fill="#ffdf89"
              opacity=".72"
              transform={'rotate(' + (i * 360) / 17 + ' 298 271)'}
            />
          ))}
        </g>
        <g stroke="var(--ink)" strokeLinecap="round" strokeLinejoin="round" fill="none">
          <g strokeWidth="5">
            <path d="M104 149L68 120M121 127L107 87M83 170L52 163" />
            <path fill="#f84b31" d="M469 9Q475 52 511 55Q476 60 473 98Q464 63 432 60Q464 49 469 9Z" />
            <path
              fill="#ffca53"
              d="M523 83Q526 105 545 109Q527 112 523 133Q519 113 501 109Q521 105 523 83Z"
              strokeWidth="3.5"
            />
            <path
              d="M37 218Q44 245 66 246Q44 251 42 279Q37 251 13 250Q35 244 37 218Z"
              fill="#fffdf5"
              strokeWidth="3.5"
            />
            <path d="M559 320L582 307M564 337L594 340M557 357L577 377" strokeWidth="4.8" />
          </g>
        </g>
      </svg>
      <div className="photoPaper behindPrint" aria-hidden="true">
        <img src={asset('styles/small/curtains.webp')} alt="" />
      </div>
      <div className="photoPaper keyPrint">
        <div className="portraitWindow">
          <img
            src={source || asset('styles/small/model.webp')}
            alt={
              source
                ? 'Current portrait'
                : 'Example of a well-lit portrait with both ears and the full hairline in view'
            }
            draggable={false}
          />
          <svg
            viewBox="0 0 300 300"
            aria-hidden="true"
            stroke="#fffdf5"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          >
            <path d="M15 55V23Q15 15 23 15H55 M245 15H277Q285 15 285 23V55 M285 245V277Q285 285 277 285H245 M55 285H23Q15 285 15 277V245" />
          </svg>
        </div>
        <div className="paperTape" aria-hidden="true" />
      </div>
      <CameraSticker />
      <div className="frameTip">
        <MontyActor quiet />
        <div>
          <span className="kicker">Monty’s tip</span>
          <p>Face the light and keep your whole head in frame.</p>
        </div>
      </div>
    </div>
  )
}
