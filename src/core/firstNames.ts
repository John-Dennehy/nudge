/**
 * First names that people type in small letters: "text jo". Only ones that mean nothing else, in any
 * place that Nudge looks for a name. So Will, Mark, Rose and Jack aren't here, and nor is anything
 * that's also someone to ring for help, such as Frank. A name that's missing only means that Nudge
 * says less, and with a capital letter it's known anyway.
 */
const NAMES = `
	aaliyah aaron abbie abby abdul abdullah abi abigail abraham adam adele adeel aditi adrian agnes ahmed aidan
	aiden aileen aimee aisha aisling akash akira alan alana albert alec aled alejandro aleksandra alex alexander
	alexandra alexis alfie ali alice alicia alina alisha alison alistair allison alyssa amanda amara amelia amina
	amir amit amy ana anders andre andrea andreea andrew andy aneesa angela angharad angie angus anika anil anita
	anjali ann anna annabel anne annette annie anthony antonio anya aoife archie aria ariana arjun arlo arthur arun
	asha ashley ashraf asif astrid audrey ava ayaan ayesha ayla barbara barney barry bartek bea beatrice becca becky
	belinda ben benjamin bernadette bernard bernie beryl beth bethan bethany betty beverley bilal blessing bobby
	boris brandon brenda brendan brian bridget bronwen bruno bryan bryn callum cameron camilla carl carla carlos
	carly carmen caroline carolyn carrie catherine cathy catrin cecilia celia celine ceri cerys charlene charles
	charlie cheryl chidi chinedu chloe chris christina christine christopher ciara cian ciaran claire clara clare
	clive colin colleen connie connor conor corinne craig cynthia daisuke damian damien dan dana daniel daniela
	danielle danny daphne darren dave david dawid deb debbie deborah debra declan deepa deepak deirdre delroy denise
	dennis derek desmond dewi dharmesh diana diane diego dimitri dominic donna doreen doris dorothy doug douglas
	duncan dylan eamonn eddie edith edward edwin eileen eilidh elaine eleanor elena eleri eli elif elijah elin
	elisabeth eliza elizabeth ella ellen ellie elliot elliott elouise elsa elsie emeka emil emilia emily emma emmanuel
	enrique eric erica erin esme esther ethan eugene eva evan evelyn evie ewa ewan ezra fatima fatimah felicity
	femi fergus fernando fiona fraser fred freda freddie freddy frederick freya gabriel gabriela gabriella gareth
	gary gavin gaynor gemma geoff geoffrey george georgie georgina gerald geraldine gerard gillian giovanni giulia
	gladys glenda gloria gordon graeme graham greg gregory greta gurpreet gwen gwyneth habiba hamza hannah hans
	hardeep harleen harold harpreet harriet harrison harvey hasan hassan hayley hector heidi helen helena henry
	hilary hiroshi howard hugh hugo humaira hussain hussein ian ibrahim ifeoma imani imogen imran ines ingrid
	ioana irena irene isaac isabel isabella isabelle isla ismail isobel ivan jackie jackson jacob jacqueline jacqui
	jake jakub james jamie jamila jane janet janice janine jason jaspreet javier jayden jayne jeanette jeff jeffrey
	jemima jen jenna jennifer jenny jeremy jermaine jerome jess jessica jessie jill jillian jim jimmy jo joan joanna
	joanne jodie joe joel johan johanna john johnny jon jonah jonathan jonny jorge jose joseph josephine joshua josie
	joyce juan judith judy julia julian julie juliet kai kamal kamil karen karim karina karl karolina kasia kate
	katherine kathleen kathryn kathy katie katy katya kavita kayleigh keiko keira keith kelechi kelly ken kenji
	kenneth kenny kerry kevin khadija khalid kian kieran kim kimberley kiran kirsten kirsty krish krishna kristina
	krystyna kumar kwame kyle lara latoya laura lauren laurence layla leah leanne lena leo leon leonard leonie leroy
	lesley leslie lewis liam lily-mae linda lindsay lindsey lionel lisa liz lizzie lloyd logan lola lorenzo lorna
	lorraine lottie louis louisa louise luca lucas lucia lucy luis luka lukas lukasz luke lydia lynda lynn lynne
	mabel maciej maddie madeleine madison magda maggie mahmoud maja malcolm malik mandy manuel marcin marco marcus
	margaret maria mariam marian marianne marie marilyn mario marion marjorie marlon marta martha martyn marvin mary
	maryam mateusz matilda matt matthew maureen maya mbali meera megan mehmet mei melanie melissa meredith mia
	michael michaela michal micheal michele michelle miguel mikael mike milena millie milly milo mina miranda
	miriam mohamed mohammad mohammed moira molly mona monica morag moses muhammad muriel musa mustafa myra nadia
	naomi nasreen natalia natalie natasha nathan nathaniel neha neil nell nia niamh nicholas nicola nicolas nicole
	niall nigel nikhil nikita nikki nina nisha noah noel noor nora noreen norma norman nuala oisin ola oleksandr
	olga oliver olivia ollie olu oluwaseun omar orla oscar osman otis owen pablo paddy padma pamela patricia patrick
	patrik paul paula pauline pawel pedro pete peter petra phil philip phillip philippa phoebe pierre piotr polly
	poonam pradeep preeti priya przemek quentin rachael rachel rafael raheem rahul raj rajesh ralph ramesh rania
	raphael rashid ravi raymond rebecca rekha renata rhiannon rhian rhodri rhona rhys ricardo richard rick ricky rita
	robert roberta roberto roger rohan roisin roland roman romeo ron ronald ronan ronnie rory rosa rosie ross rowan
	roxanne roy rukhsana rupert russell ruth ryan sabrina sadia saeed saira sally sam samantha samir samira samuel
	sana sandeep sandra sanjay sara sarah saskia scott sean sebastian selina serena sergei shabana shanice shannon
	sharon shaun shauna sheila shelley shirley shivani shona siân sian sienna simon simone sinead siobhan sofia
	sofie sonia sophia sophie stacey stan stanislaw stefan stella stephanie stephen steve steven stewart stuart
	sunil sunita surinder susan susanna susie suzanne sylvia tadeusz tahir tamara tamsin tania tanya tara tariq
	tasha tatiana temi teresa terence teri tess thandi thandiwe theo theresa thomas tia tiffany tim timothy tina
	tobias toby tom tomasz tommy toni tony tracey tracy trevor tristan trudy tunde uma usman valerie vanessa vera
	veronica vicky victor vijay vikram vincent vivek vivian vivienne vladimir wanda wayne wendy wilfred william
	winifred winston wojciech xavier yasmin yasmine yolanda yuki yusuf yvette yvonne zac zach zachary zahra zainab
	zara zayn zoe zoë zofia zuzanna
`
export const FIRST_NAMES: ReadonlySet<string> = new Set(NAMES.trim().split(/\s+/))
