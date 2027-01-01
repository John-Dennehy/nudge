/**
 * What someone could type, and the other way to do it that Nudge should offer once it has failed.
 * Null is no idea, and that's right wherever Nudge can't be sure it suits the whole thing. Add a line
 * here for anything it ever gets wrong.
 */
export const OTHER_WAY: [typed: string, other: string | null][] = [
	// Calls that could be messages
	['Ring the school', 'message the school'],
	['Call Mum', 'message Mum'],
	['Ring the garage about the MOT', 'message the garage about the MOT'],
	['Call my sister back', 'message my sister back'],
	// Not calls at all, or nobody to write to
	['Call it a day', null],
	['Ring the changes', null],
	['Ring the bell', null],
	['Call the kids in for tea', null],
	// Calls where a message wouldn't do: nobody Nudge can be sure reads one
	['Ring the dentist', 'write down what to say, then ring the dentist'],
	[
		'Ring the bank about my new card',
		'write down what to say, then ring the bank about my new card',
	],
	['Ring the plumber', null],
	['Ring Beat', null],
	// Online
	['Book the MOT', 'book the MOT online'],
	['Book train tickets', 'book train tickets online'],
	['Renew my passport', 'renew my passport online'],
	['Renew the library books', 'renew the library books online'],
	['Pay the council tax', 'pay the council tax online'],
	['Buy school shoes', 'buy school shoes online'],
	['Do the food shop', 'do the food shop online'],
	['Book club', null],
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
	['Read the room', null],
	['Tidy the kitchen for 20 minutes', 'tidy the kitchen for 20 minutes with music on'],
	// Another time, another place, or not alone
	['Write to Nan', 'write to Nan in just one line'],
	['Book a plumber', 'book a plumber by message'],
	['Take the bins out', 'take the bins out next time I go out'],
	['Have a shower', 'have a quick wash at the sink'],
	['Go to the gym', 'go to the gym with someone'],
	['Go for a walk', 'go for a walk just round the block'],
	['Cook dinner', 'have something on toast'],
	['Order my prescription', 'order my prescription online'],
	// It says when already, or who with
	['Take the bins out at 7', 'ask someone to take the bins out at 7'],
	['Go for a walk with Sam', 'go for a walk with Sam just round the block'],
	// Silly or unkind to do by halves, or some other way
	['Drop the kids at school', null],
	['Pick the kids up', null],
	['Change the baby', null],
	['Feed the cat', null],
	['Take my tablets', null],
	['Take Mum to the airport', null],
	['Catch the train', null],
	['Turn the oven off', null],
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
