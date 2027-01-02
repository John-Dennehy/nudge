/**
 * What people in the UK call the things they take, in plain letters. New medicines are named by rule,
 * so most are known by how they end: "sertraline", "amlodipine", "omeprazole". Not "tablet" by itself,
 * as that's more often a screen. It can't be complete, so nothing that matters should need it to be:
 * "stop taking" something Nudge has never heard of counts as a medicine as well (medicine.ts).
 */
export const MEDICINES = [
	'pills|tablets|meds|medications?|medicines?|(?:the|mini|sleeping|iron|water|heart) (?:pill|tablet)',
	'pain ?killers?|anti ?(?:depressants?|psychotics?|biotics?|histamines?|coagulants?)|steroids?|beta ?blockers?|blood thinners?|statins?|ssris?|hrt|sedatives?|opioids?|opiates?|laxatives?|contraception|contraceptives?|birth control|testosterone|oestrogen|estrogen',
	'paracetamol|ibuprofen|nurofen|aspirin|co ?codamol|co ?dydramol|\\w*codeine|\\w*morph|morphine|fentanyl|tramadol|methadone|buprenorphine|subutex|naltrexone|antabuse',
	'insulin|lithium|warfarin|digoxin|clopidogrel|gliclazide|methotrexate|tamoxifen|ramipril|furosemide|salbutamol|ventolin|valproate|melatonin',
	'ozempic|wegovy|mounjaro|saxenda|prozac|valium|xanax|seroquel|abilify|cipralex|lustral|seroxat|cymbalta|lyrica|epilim|depakote|nytol|viagra|sildenafil',
	'ritalin|concerta|elvanse|medikinet|equasym|xaggitin|strattera|intuniv|guanfacine|zopiclone',
	`\\w{2,}(?:${[
		'traline|opram|oxetine|faxine|azodone|triptyline|apine|peridone|piprazole',
		'azepam|azolam|zepine|trigine|gabalin|gabapentin|phenidate|amfetamine|amphetamine',
		'april|opril|olol|sartan|dipine|statin|prazole|thiazide|zosin|xaban|formin|glutide|gliptin|gliflozin',
		'cillin|mycin|floxacin|cycline|conazole|profen|proxen|fenac|codone|morphone|triptan|tidine|ratadine|irizine|olone|asone|thyroxine|lukast',
	].join('|')})|gabapentin|naproxen`,
].join('|')
