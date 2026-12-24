/** Saves text as a JSON file on this device. Nothing is sent anywhere. */
export function downloadText(name: string, text: string) {
	const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
	const link = document.createElement('a')
	link.href = url
	link.download = name
	document.body.append(link)
	link.click()
	link.remove()
	// Some browsers read the file after the click returns, so let go of it a little later.
	setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
