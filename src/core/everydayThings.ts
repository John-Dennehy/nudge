/**
 * The names of everyday things, for taskHelp.ts to put into whole phrases, and for ordinary.ts to
 * tell which words Nudge knows.
 */

export const ROOMS =
	'house|flat|kitchen|bathroom|toilet|loo|bedroom|living room|front room|sitting room|lounge|dining room|hall|hallway|landing|office|study|playroom|utility room|conservatory|porch|room'
export const SURFACES =
	'desk|table|worktops?|side|sides|surfaces?|counters?|shelf|shelves|window ?sills?|coffee table|dressing table'
export const STORAGE =
	'drawers?|cupboards?|wardrobes?|pantry|larder|shed|garage|loft|toy box|bookcase|filing cabinet'
export const FLOORS = 'floors?|stairs|carpets?|rugs?|patio|path|drive|decking|balcony|car|van'
export const WASHING =
	'washing|laundry|ironing|clothes|towels?|sheets|bedding|socks|shirts?|t-shirts?|jumpers?|uniforms?'
export const CLOTHES =
	'clothes|shoes|trainers|boots|slippers|sandals|coats?|jackets?|jumpers?|cardigans?|shirts?|t-shirts?|tops?|blouses?|trousers|jeans|leggings|shorts|skirts?|dress|dresses|suits?|ties?|socks|tights|pants|underwear|bras?|pyjamas|hats?|gloves|scarf|scarves|belts?|uniforms?|costumes?|swimsuit|wellies'
export const GROCERIES =
	'milk|bread|eggs|butter|cheese|yoghurts?|yogurts?|fruit|apples|bananas|veg|vegetables|salad|potatoes|onions|tomatoes|pasta|rice|cereal|flour|sugar|meat|chicken|fish|snacks|crisps|biscuits|cake|chocolate|juice|water|wine|beer|food|groceries|shopping|coffee|tea|tea ?bags|cat food|dog food|pet food|cat litter|toilet (?:rolls?|paper)|kitchen roll|tissues|washing[- ]up liquid|washing powder|detergent|bleach|cleaning stuff|dishwasher tablets|shampoo|conditioner|soap|shower gel|toothpaste|toothbrush(?:es)?|deodorant|sun ?cream|plasters|paracetamol|ibuprofen|nappies|wipes|formula|bin bags|batteries|stamps|envelopes|light ?bulbs?'
export const GOODS =
	'plates?|bowls?|cups?|mugs?|glasses|cutlery|pans?|kettle|toaster|microwave|hoover|vacuum|iron|fridge|freezer|washing machine|dishwasher|towels?|bedding|sheets|duvets?|pillows?|curtains|blinds?|lamps?|rugs?|mattress|sofa|chairs?|table|desk|shelves|bookcase|mirror|paint|brushes|tools?|screws|nails|drill|ladder|plants?|flowers|seeds|compost|pots?|books?|notebooks?|pens?|pencils?|paper|ink|printer|folders?|cards?|wrapping paper|sellotape|candles?|toys?|games?|puzzle|phone|phone case|charger|cable|headphones|laptop|tablet|watch|bags?|suitcase|rucksack|umbrella|lunch ?box|water bottle|tickets?|tyres?|helmet|lock|bike|tent|sleeping bag|lead|collar|cat flap|car seat|pram|cot|buggy|dummies'
export const BILLS =
	'bills?|rent|invoices?|fines?|fees?|deposit|council tax|tax|mortgage|subscription|membership|parking|parking ticket|school trip|trip|school dinners|credit card|loan|insurance|tv licen[cs]e|service charge|direct debit|tickets?|lessons?'
export const WORKERS =
	'window cleaner|cleaner|gardener|plumber|electrician|builder|roofer|decorator|painter|handyman|locksmith|mechanic|babysitter|childminder|nanny|tutor|dog walker|dog sitter|cat sitter|landlord|milkman|dentist|hairdresser|barber|accountant|solicitor|photographer|removal company|skip hire|carpet cleaner'
export const PAPERS =
	'forms?|letters?|contracts?|cards?|lease|documents?|papers?|paperwork|permission slip|slip|cheques?|petition|agreement|tenancy agreement'
export const FORMS =
	'application|application form|form|claim|claim form|tax return|expenses|timesheet|survey|questionnaire'
export const PARCELS = 'parcels?|packages?|post|deliver(?:y|ies)|orders?'
export const CHILDREN =
	'kids?|children|child|boys|girls|son|daughter|sons|daughters|grandkids|grandchildren|grandson|granddaughter|niece|nephew|twins'
export const PETS =
	'cats?|dogs?|fish|goldfish|rabbits?|hamsters?|guinea pigs?|gerbils?|chickens|hens|ducks|birds|budgies?|parrot|tortoise|snake|horses?|pon(?:y|ies)|pets?|puppy|puppies|kittens?'
export const PLACES = `shops?|supermarket|post office|library|pharmacy|chemist|park|gym|tip|dump|recycling centre|pool|swimming pool|leisure centre|cinema|theatre|museum|zoo|beach|market|garden centre|bank|dentists?|opticians?|hairdressers?|barbers?|garage|vets?|launderette|café|cafe|pub|allotment|playground|soft play|school|nursery|college|church|mosque|temple|synagogue|tesco|asda|lidl|aldi|sainsbury['’]?s|morrisons|waitrose|ikea|b&q`
export const MACHINES =
	'phone|laptop|computer|pc|mac|tablet|ipad|kindle|watch|printer|tv|router|wi-?fi|speaker|console|xbox|playstation|switch|camera|headphones|toothbrush|power bank'
export const PROGRAMS = 'software|apps?|windows|browser|antivirus|photos|files|drivers'
export const BROKEN =
	'taps?|toilet|cistern|sink|shower|shower head|bath|plug|radiators?|boiler|doors?|door handle|handle|hinge|locks?|windows?|blinds?|curtain rail|shelf|shelves|drawers?|cupboard|chair|table|bed|fence|gate|shed|gutter|roof|lights?|lamp|light ?bulbs?|bulbs?|fuse|socket|switch|smoke alarm|batter(?:y|ies)|bike|puncture|tyres?|brakes|chain|washing machine|dishwasher|fridge|freezer|oven|cooker|hob|hoover|vacuum|toaster|kettle|printer|phone screen|filter|drains?'
export const TO_BUILD =
	'shelf|shelves|bookcase|wardrobe|bed|bunk beds?|cot|desk|table|chairs?|chest of drawers|cabinet|tv stand|flat[- ]?pack|furniture|shed|tent|trampoline|barbecue|bbq|pram|buggy|blinds?|curtains|curtain rail|pictures?|picture frames?|mirror|posters?|christmas tree|christmas lights|fairy lights|decorations|bunting|notice ?board|clock|hooks?'
/** Nothing to put together first. */
export const TO_HANG =
	'pictures?|picture frames?|paintings?|photos?|mirrors?|posters?|clock|notice ?board'
export const UNWANTED = `${CLOTHES}|sofa|mattress|bed|chairs?|table|wardrobe|furniture|boxes|cardboard|junk|rubbish|clutter|toys?|books?|magazines|papers|paperwork|food|tv|fridge|freezer|washing machine|carpet|paint|tyres?|batteries|cables|stuff|things|bike|cot|pram`
export const TO_SELL = `${CLOTHES}|sofa|bed|chairs?|table|desk|wardrobe|furniture|toys?|books?|games?|bike|phone|laptop|tablet|ipad|tv|camera|console|xbox|playstation|guitar|piano|keyboard|cot|pram|buggy|lego|records|tickets`
export const MEALS = 'breakfast|lunch|dinner|tea|supper|brunch'
export const DISHES =
	'dinner|meals?|supper|lasagne|curry|soup|stew|chilli|roast|roast dinner|sunday lunch|pasta|stir[- ]fry|casserole|pie|risotto|omelette|pizza'
export const DOCUMENTS =
	'forms?|tickets?|boarding pass(?:es)?|labels?|returns label|letters?|photos?|pictures?|documents?|cv|essay|homework|map|recipe|invoice|worksheets?|posters?'
export const LOSABLE =
	'keys?|car keys?|passport|phone|charger|glasses|wallet|purse|bag|remote|remote control|bank card|card|watch|ring|headphones|earphones|shoes|gloves|hat|coat|umbrella|birth certificate|certificates?|driving licen[cs]e|licen[cs]e|letter|form|receipt|paperwork|password|recipe|book|notebook|lunch ?box|pe kit|other sock'
export const TO_BOOK = `haircuts?|dentists?|doctor|doctor['’]s|gp|table|trains?|train tickets|tickets?|flights?|hotel|campsite|holiday|mot|service|car|car service|appointments?|dentist appointment|doctor['’]s appointment|taxi|cab|blood test|eye test|smear test|hearing test|flu jab|jab|vaccinations?|boiler service|class|lessons?|driving lessons?|driving test|theory test|cleaner|plumber|electrician|babysitter|window cleaner|massage|vet|vets|meeting|meeting room|room|parents['’]? evening|restaurant|delivery|food delivery|slot|supermarket delivery|time off|annual leave|leave`
export const TO_CANCEL =
	'subscriptions?|memberships?|gym|gym membership|appointments?|direct debits?|standing order|orders?|bookings?|reservation|free trial|trial|insurance|policy|contract|phone contract|broadband|tv package|netflix|spotify|prime|amazon prime|disney|disney plus|sky|now tv|audible|apple tv|dentist|hotel|flights?|tickets?|delivery|milk|newspaper'
export const TO_RENEW =
	'passport|licen[cs]e|driving licen[cs]e|tv licen[cs]e|insurance|membership|subscription|permit|parking permit|bus pass|railcard|travel card|prescription|car tax|library books?|library card|lease|tenancy|warranty|visa|antivirus'
