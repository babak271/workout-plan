/** Fails the whole run at once, instead of letting every test time out. */
export default async function requireEmulator() {
    try {
        await fetch('http://127.0.0.1:8080/', {signal: AbortSignal.timeout(3000)})
    } catch {
        throw new Error('Run npm run emulators:start first.')
    }
}
