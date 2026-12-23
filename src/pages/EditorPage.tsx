import {useCallback, useEffect, useState} from 'react'
import Button from '../components/button.tsx'
import {ErrorText, Notice, PageTitle, PlanNotice, SignInNotice} from '../components/notices.tsx'
import PlanEditor from '../components/plan_editor.tsx'
import {useSession} from '../firebase/session.tsx'
import {useCopyPlan} from '../firebase/useCopyPlan.ts'
import {usePerUser} from '../firebase/usePerUser.ts'
import {usePlan} from '../firebase/usePlan.ts'
import {emptyPlan, fingerprint, newId} from '../lib/plan.ts'
import {findDraft, type StoredDraft} from '../lib/stored_draft.ts'
import type {PlanContent} from '../types/plan.ts'

/** `id` is a plan's ID, 'starter', or 'new' for a plan that is not stored yet. */
export default function EditorPage({id}: { id: string }) {
    if (id === 'starter') return <CopyStarter/>
    return <Editor id={id} title={id === 'new' ? 'New plan' : 'Edit plan'}/>
}

function Editor({id, title}: { id: string, title: string }) {
    const {uid} = useSession()
    const load = usePlan(id === 'new' ? null : id, {latest: true})
    // the ID is made here, not on Save, so that saving again after a failure cannot give two plans
    const newPlan = usePerUser(() => ({id: newId(), content: emptyPlan()}))
    // once open it stays, also when the person is signed out, so that no edits are lost
    const [opened, setOpened] = useState<StoredDraft & { ownerUid: string, restored: boolean }>()
    const close = useCallback(() => setOpened(undefined), [])

    if (opened) return <PlanEditor key={opened.id} {...opened} onClose={close}/>

    if (uid !== null) {
        const open = (planId: string, content: PlanContent) =>
            setOpened({page: id, id: planId, content, known: [fingerprint(content)], ownerUid: uid, restored: false})
        const draft = findDraft(uid, id)
        if (draft) setOpened({...draft, ownerUid: uid, restored: true})
        else if (id === 'new') open(newPlan.id, newPlan.content)
        else if (load.state === 'done' && load.value) open(id, load.value)
    }
    return <PlanNotice title={title} load={load}/>
}

/** The starter cannot be changed itself. */
function CopyStarter() {
    const {status} = useSession()
    const {copyStarter, busy, message} = useCopyPlan({replace: true})
    // They signed in to get the copy. It has to wait for the store of the new session.
    const [pending, setPending] = useState(false)

    useEffect(() => {
        if (!pending || status !== 'signedIn') return
        setPending(false)
        copyStarter()
    }, [pending, status, copyStarter])

    const label = 'Make a copy to edit'
    const reason = <p>The starter plan stays as it is. Make your own copy, and change that.</p>
    return (
        <>
            <PageTitle>Edit plan</PageTitle>
            {status === 'signedIn' ? (
                <Notice>
                    {reason}
                    {message && <ErrorText>{message}</ErrorText>}
                    <Button primary disabled={busy} onClick={copyStarter}>{busy ? 'Making a copy…' : label}</Button>
                </Notice>
            ) : <SignInNotice needed label={label} onSignedIn={() => setPending(true)}>{reason}</SignInNotice>}
        </>
    )
}
