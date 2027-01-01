declare global {
	interface Window {
		nudgeHasStarted?: true
		nudgeIsDoneEarly?: true
	}
}

/**
 * Runs before anything shows. The box can be typed in before the rest of Nudge has loaded, which
 * takes seconds on a slow phone. Pressing "I'm done" then would reload the page and lose the words,
 * so it's remembered instead, and the button dims (styles.css) to show that it was pressed.
 */
export const REMEMBER_EARLY_DONE = `addEventListener('submit',function(event){if(window.nudgeHasStarted)return;event.preventDefault();window.nudgeIsDoneEarly=true;event.target.setAttribute('data-waiting','')},true)`

/** Whether they pressed "I'm done" before Nudge could do anything about it. Says so once. */
export function takeEarlyDone(): boolean {
	const isEarly = window.nudgeIsDoneEarly === true
	window.nudgeHasStarted = true
	delete window.nudgeIsDoneEarly
	document.querySelector('form[data-waiting]')?.removeAttribute('data-waiting')
	return isEarly
}
