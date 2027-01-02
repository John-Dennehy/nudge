/**
 * What people call the things they take, in plain letters. New medicines are named by rule, so most
 * are known by how they end: "sertraline", "citalopram", "omeprazole". Not "tablet" by itself, as
 * that's more often a screen.
 */
export const MEDICINES = [
	'pills|tablets|meds|medications?|medicines?|(?:the|sleeping|iron|water|heart) (?:pill|tablet)',
	'pain ?killers?|anti ?depressants?|anti ?psychotics?|anti ?biotics?|steroids?|beta ?blockers?|statins?|hrt|sedatives?|opioids?|opiates?',
	'paracetamol|ibuprofen|nurofen|aspirin|co ?codamol|codeine|morphine|tramadol|methadone|insulin|lithium|warfarin',
	'prozac|valium|xanax|ritalin|concerta|elvanse|medikinet|strattera|temazepam|zopiclone',
	'\\w{3,}(?:traline|opram|oxetine|azepam|azolam|faxine|apine|peridone|opril|olol|sartan|statin|prazole|cillin|gabalin|gabapentin|thyroxine|triptyline|azodone|azapine|formin|phenidate|amfetamine|amphetamine)',
].join('|')
