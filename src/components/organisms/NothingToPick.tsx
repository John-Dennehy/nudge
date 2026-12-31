/** Stands in for the notes when no goal is ready to start. */
export function NothingToPick() {
	return (
		<section aria-labelledby="nothing-to-pick" className="space-y-3">
			<h1 id="nothing-to-pick" className="text-headline font-bold">
				Nothing to pick just now.
			</h1>
			<p>Got something in your head? Pop it in below.</p>
		</section>
	)
}
