import { useEffect } from 'react'

declare global {
	interface Window {
		nudgeHasStarted?: true
		nudgeIsDoneEarly?: true
	}
}

/** How long loading can take before the page says something about it. */
const SLOW_MS = 15_000

/**
 * Runs before anything shows. The box can be typed in before the rest of Nudge has loaded, which
 * takes seconds on a slow phone, and may never happen on a bad line.
 *
 * Pressing "I'm done" then would reload the page and lose the words, so it's remembered instead, and
 * the button dims (styles.css) to show that it was pressed. If the rest doesn't come, a class has
 * StartTrouble.tsx say so. Nothing ever reloads by itself.
 */
export const WHILE_STARTING = `(function(){function say(name){if(!window.nudgeHasStarted)document.documentElement.classList.add(name)}addEventListener('submit',function(event){if(window.nudgeHasStarted)return;event.preventDefault();if(event.target.querySelector('#new-thought'))window.nudgeIsDoneEarly=true;event.target.setAttribute('data-waiting','')},true);addEventListener('error',function(event){var from=event.target;if(from===window||from.tagName==='SCRIPT')say('failed-start')},true);setTimeout(function(){say('slow-start')},${SLOW_MS})})()`

/** Whether they pressed "I'm done" before Nudge could do anything about it. */
export function takeEarlyDone(): boolean {
	const isEarly = window.nudgeIsDoneEarly === true
	delete window.nudgeIsDoneEarly
	return isEarly
}

/** Once everything's here. Parts of the page can still be starting, so an early press is left for them. */
export const useStarted = () =>
	useEffect(() => {
		window.nudgeHasStarted = true
		document.documentElement.classList.remove('slow-start', 'failed-start')
		document.querySelector('form[data-waiting]')?.removeAttribute('data-waiting')
	}, [])
