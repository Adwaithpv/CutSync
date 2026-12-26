import React from 'react'
import { ScanLine, Scissors } from 'lucide-react'
import { hairFields, hairProfile } from './hair'

export function HairFields({ hair, changeHair, disabled = false, prefix = 'hair', confidence }) {
  return (
    <div className="hairFields">
      {Object.entries(hairFields).map(([key, [label, options]]) => (
        <label key={key} className={key === 'length' && hair.length === 'unknown' ? 'needsLength' : ''}>
          <span>{label}</span>
          <select
            aria-label={label}
            name={prefix + '-' + key}
            disabled={disabled}
            value={hair[key]}
            onChange={(e) => changeHair(key, e.target.value)}
          >
            {Object.entries(options).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
          {confidence && (
            <small className="estimateSource" data-level={confidence[key]}>
              {confidence[key] === 'manual'
                ? 'Entered manually'
                : hair[key] === 'unknown'
                  ? 'Needs a check'
                  : confidence[key] === 'high'
                    ? 'Clear estimate'
                    : 'Approximate'}
            </small>
          )}
        </label>
      ))}
    </div>
  )
}

export function HairProfile({ cut, changeHair, compact = false, disabled = false, scan }) {
  const h = hairProfile(cut.hair)
  const uncertain = h.length === 'unknown'
  return (
    <section className={'hairProfile' + (compact ? ' compact' : '')} aria-label="Your hair today">
      <div className="hairIntro">
        <h2>
          <Scissors size={18} />
          Your hair today
        </h2>
        {!compact && <small>{cut.evidence || 'Use the length you have now, before styling.'}</small>}
        {scan && (
          <button type="button" className="profileScan" onClick={scan} disabled={disabled}>
            <ScanLine size={17} />
            {cut.scan ? 'Scan again' : 'Scan my hair'}
          </button>
        )}
      </div>
      <HairFields hair={h} {...{ changeHair, disabled }} />
      <small className="hairHint">
        {uncertain
          ? 'Check the top length to see current options, or leave it unsure if there’s no usable length.'
          : h.density === 'unknown' || h.texture === 'unknown'
            ? cut.scan
              ? 'Some details are unclear. Correct them here or leave them as unsure.'
              : scan
                ? 'Add side and top photos for automatic estimates, or edit these fields yourself.'
                : 'Check your texture and coverage, or leave them unsure.'
            : h.density === 'light'
              ? 'We’ll keep the weight you have and avoid filling in lighter areas in the preview.'
              : 'Check the front when dry and loose. Use the coverage you see at the hairline and crown.'}
      </small>
    </section>
  )
}
