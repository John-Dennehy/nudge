/**
 * What someone could type, and the other way to do it that Nudge should offer once it has failed.
 * Null is no idea, and that's right wherever Nudge can't be sure it suits the whole thing. Add a line
 * here for anything it ever gets wrong.
 */
export const OTHER_WAY: [typed: string, other: string | null][] = [
	// Calls that could be messages
	['Ring the dentist', 'message the dentist'],
	['Call Mum', 'message Mum'],
	['Ring the garage about the MOT', 'message the garage about the MOT'],
	['Phone the bank to cancel my card', 'message the bank to cancel my card'],
	['Call my sister back', 'message my sister back'],
	// Not calls at all, or nobody to write to
	['Call it a day', null],
	['Ring the changes', null],
	['Ring the bell', null],
	['Call the kids in for tea', null],
	// Online
	['Book the MOT', 'book the MOT online'],
	['Book train tickets', 'book train tickets online'],
	['Renew my passport', 'renew my passport online'],
	['Renew the library books', 'renew the library books online'],
	['Pay the council tax', 'pay the council tax online'],
	['Buy school shoes', 'buy school shoes online'],
	['Do the food shop', 'do the food shop online'],
	['Book club', null],
	['Book a plumber', null],
	['Renew my vows', null],
	['Pay attention in class', null],
	['Pay my respects to Jim', null],
	['Buy time', null],
	// A bit at a time
	['Tidy the kitchen', 'just a few minutes of it, then stop'],
	['Clean the bathroom', 'just a few minutes of it, then stop'],
	['Sort out the shed', 'just a few minutes of it, then stop'],
	['Write the report', 'just a few minutes of it, then stop'],
	['Do my tax return', 'just a few minutes of it, then stop'],
	['Weed the flower beds', 'just a few minutes of it, then stop'],
	['Read my book', 'just a few minutes of it, then stop'],
	['Just start: tidy the kitchen', 'just a few minutes of it, then stop'],
	['Clean the wound', null],
	['Clear the air with Sam', null],
	['Sort my life out', null],
	['Write to Nan', null],
	['Read the room', null],
	['Tidy the kitchen for 20 minutes', null],
	// Silly or unkind to do by halves, or some other way
	['Drop the kids at school', null],
	['Pick the kids up', null],
	['Change the baby', null],
	['Feed the cat', null],
	['Take my tablets', null],
	['Take Mum to the airport', null],
	['Go to the gym', null],
	['Catch the train', null],
	['Turn the oven off', null],
	['Have a shower', null],
	['Blue folder', null],
	// Hard things
	['Ring the funeral director', null],
	['Call Dad about the biopsy results', null],
	['Tell Sam we’re splitting up', null],
	['Write the eulogy', null],
	['Book the cremation', null],
	['Sort out Mum’s ashes', null],
	['Ring the police', null],
]
