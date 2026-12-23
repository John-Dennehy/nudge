import { createFileRoute } from '@tanstack/react-router'
import { logIn } from '@/server/login'

export const Route = createFileRoute('/login')({
	validateSearch: (search): { wrong?: number } => (search.wrong ? { wrong: 1 } : {}),
	head: () => ({ meta: [{ title: 'Log in · Nudge' }, { name: 'robots', content: 'noindex' }] }),
	server: { handlers: { POST: ({ request }) => logIn(request) } },
	component: Login,
})

function Login() {
	const { wrong } = Route.useSearch()
	return (
		<form method="post" action="/login" className="panel mx-auto mt-10 max-w-md space-y-5 p-6">
			<h1 className="text-3xl font-bold">Log in to Nudge</h1>
			<div className="space-y-2">
				<label htmlFor="password" className="block text-lg font-bold">
					Password
				</label>
				<input
					id="password"
					name="password"
					type="password"
					autoComplete="current-password"
					required
					aria-invalid={wrong ? true : undefined}
					aria-describedby={wrong ? 'wrong' : undefined}
					className="min-h-11 w-full rounded-full border border-edge bg-paper px-4"
				/>
				{wrong && (
					<p id="wrong" role="alert" className="text-sm text-apricot">
						That password didn’t work. Have another go.
					</p>
				)}
			</div>
			<button type="submit" className="btn-primary">
				Log in
			</button>
		</form>
	)
}
