// Runs the Firebase emulators in a throwaway Docker container: node scripts/emulators.mjs start|stop|clean
import {execFileSync, spawn, spawnSync} from 'node:child_process'
import {connect} from 'node:net'
import {fileURLToPath} from 'node:url'
import {setTimeout as sleep} from 'node:timers/promises'

// The image, the container and the label of every image built here; nothing else in Docker is touched.
// The label finds the images that lose the name when the Dockerfile changes.
const NAME = 'workout-plan-emulators'
const PORTS = [8080, 9099] // Firestore, Auth
const root = fileURLToPath(new URL('..', import.meta.url))

class Failure extends Error {}

/** Runs docker and returns its trimmed output. */
function docker(...args) {
    return execFileSync('docker', args, {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim()
}

function requireDocker() {
    const {error, status} = spawnSync('docker', ['info'], {stdio: 'ignore'})
    if (error || status !== 0) throw new Failure('Docker is not running. Start Docker, then try again.')
}

/** 'running', another Docker state such as 'exited', or null if there is no container. */
function containerState() {
    return docker('ps', '-a', '--filter', `name=^${NAME}$`, '--format', '{{.State}}') || null
}

const portInUse = (port) => new Promise((resolve) => {
    const socket = connect({host: '127.0.0.1', port})
    socket.once('connect', () => {
        socket.destroy()
        resolve(true)
    })
    socket.once('error', () => resolve(false))
})

/** Docker accepts connections before the emulator listens, so only an HTTP answer counts. */
const answers = (port) => fetch(`http://127.0.0.1:${port}/`, {signal: AbortSignal.timeout(1000)})
    .then((response) => response.ok, () => false)

async function waitUntilReady() {
    // --rm deletes a container that exits, logs included, so keep the latest output here
    let output = ''
    const logs = spawn('docker', ['logs', '--follow', NAME])
    const keep = (chunk) => output = (output + chunk).slice(-4000)
    logs.stdout.on('data', keep)
    logs.stderr.on('data', keep)
    try {
        for (const end = Date.now() + 120_000; Date.now() < end; await sleep(500)) {
            if ((await Promise.all(PORTS.map(answers))).every(Boolean)) return
            if (containerState() !== 'running') throw new Failure(`The emulators stopped while starting:\n${output}`)
        }
        // or the next start would wait on this one again; spawnSync, so that the output is shown whatever happens
        spawnSync('docker', ['rm', '--force', NAME], {stdio: 'ignore'})
        throw new Failure(`The emulators did not answer within 2 minutes:\n${output}`)
    } finally {
        logs.kill()
    }
}

async function start() {
    requireDocker()
    const state = containerState()
    if (state !== 'running') {
        // left over from a start that failed
        if (state) docker('rm', '--force', NAME)
        for (const port of PORTS) {
            if (await portInUse(port)) {
                throw new Failure(`Port ${port} is already in use. Stop whatever is using it, then try again.`)
            }
        }
        console.log(`Building ${NAME} (the first time takes a few minutes)...`)
        execFileSync('docker', ['build', '--tag', NAME, '--label', NAME, `${root}emulators`], {stdio: 'inherit'})
        // These are single-file mounts: an editor that saves by replacing the file leaves the container
        // without it. Restart after editing the rules. (test:rules loads them from disk itself.)
        docker('run', '--detach', '--rm', '--init', '--name', NAME,
            ...PORTS.flatMap((port) => ['--publish', `127.0.0.1:${port}:${port}`]),
            ...['firebase.json', 'firestore.rules'].flatMap((file) =>
                ['--mount', `type=bind,source=${root}${file},target=/app/${file},readonly`]),
            NAME)
    }
    await waitUntilReady()
    console.log('Emulators ready: Firestore on 127.0.0.1:8080, Auth on 127.0.0.1:9099.')
}

async function stop() {
    requireDocker()
    if (!containerState()) {
        console.log('The emulators are not running.')
        return
    }
    docker('rm', '--force', NAME)
    console.log('Emulators stopped.')
}

async function clean() {
    await stop()
    // by name too, for an image built before there was a label
    const images = new Set([`label=${NAME}`, `reference=${NAME}`].flatMap((filter) =>
        docker('images', '--all', '--quiet', '--no-trunc', '--filter', filter).split('\n').filter(Boolean)))
    if (images.size === 0) return
    docker('image', 'rm', ...images)
    console.log(`Removed ${images.size} ${NAME} image(s).`)
}

const command = {start, stop, clean}[process.argv[2]]
try {
    if (!command) throw new Failure('Usage: node scripts/emulators.mjs start|stop|clean')
    await command()
} catch (error) {
    // a failed docker command explains itself on stderr
    console.error(error instanceof Failure ? error.message : error.stderr || error.message)
    process.exitCode = 1
}
