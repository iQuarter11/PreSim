"use client";
/** The large Design / Calculate switch at the bottom of the block bank. */
export default function ModeSwitch({
  calculating,
  onChange,
}: {
  calculating: boolean;
  onChange: (calculating: boolean) => void;
}) {
  return (
    <div className="mode-switch" role="radiogroup" aria-label="Mode">
      <button
        type="button"
        role="radio"
        aria-checked={!calculating}
        className={!calculating ? "on" : ""}
        onClick={() => onChange(false)}
      >
        <strong>Design</strong>
        <small>
          Draw and label. Enter any flows you know; nothing is checked.
        </small>
      </button>
      <button
        type="button"
        role="radio"
        aria-checked={calculating}
        className={calculating ? "on" : ""}
        onClick={() => onChange(true)}
      >
        <strong>Calculate</strong>
        <small>
          Work through material balances from the feed and show what is missing.
        </small>
      </button>
    </div>
  );
}
