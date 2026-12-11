import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {getDownloadURL, ref, uploadBytes} from 'firebase/storage';
import {auth, db, storage} from './firebase';
import type {AssetItem, CatalogRequest, Ticket} from '../types/opsly';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/**
 * Syncs the signed-in Firebase user's public + private profile and workspace membership
 * safely under hardened Firestore rules (client SDK).
 */
export async function syncFirebaseUserAndWorkspace(params: {
  orgId: string;
  orgName: string;
  orgSlug: string;
  planId: 'starter' | 'growth' | 'enterprise';
  roleId: string;
  team: string;
  displayName: string;
  email: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const uid = user.uid;

  const userPath = `users/${uid}`;
  const privatePath = `users/${uid}/private/info`;
  const wsPath = `workspaces/${params.orgId}`;
  const memberPath = `workspaces/${params.orgId}/members/${uid}`;

  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    const batch = writeBatch(db);

    if (!userSnap.exists()) {
      batch.set(doc(db, 'users', uid), {
        uid,
        displayName: params.displayName.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'users', uid), {
        displayName: params.displayName.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(
      doc(db, 'users', uid, 'private', 'info'),
      {
        uid,
        email: params.email.slice(0, 160),
        defaultOrgId: params.orgId,
        updatedAt: serverTimestamp(),
      },
      {merge: true},
    );

    const wsSnap = await getDoc(doc(db, 'workspaces', params.orgId));
    if (!wsSnap.exists()) {
      batch.set(doc(db, 'workspaces', params.orgId), {
        id: params.orgId,
        name: params.orgName.slice(0, 140),
        slug: params.orgSlug.slice(0, 120),
        planId: params.planId,
        ownerUid: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const memberSnap = await getDoc(doc(db, 'workspaces', params.orgId, 'members', uid));
    if (!memberSnap.exists()) {
      batch.set(doc(db, 'workspaces', params.orgId, 'members', uid), {
        uid,
        name: params.displayName.slice(0, 120),
        email: params.email.slice(0, 160),
        roleId: params.roleId,
        team: params.team.slice(0, 80),
        activeSeat: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    // Non-fatal in hybrid mode; log structured info if rules reject
    try {
      handleFirestoreError(err, OperationType.WRITE, `${userPath} | ${privatePath} | ${wsPath} | ${memberPath}`);
    } catch {
      // swallow after structured logging so REST workspace remains responsive
    }
  }
}

export async function mirrorTicketToFirestore(orgId: string, ticket: Ticket): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const ticketPath = `workspaces/${orgId}/tickets/${ticket.id}`;
  try {
    const refDoc = doc(db, 'workspaces', orgId, 'tickets', ticket.id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        id: ticket.id,
        ticketNumber: ticket.ticketNumber || ticket.id,
        subject: ticket.subject.slice(0, 240),
        description: (ticket.description || '').slice(0, 8000),
        kind: ticket.kind,
        category: ticket.category.slice(0, 80),
        team: ticket.team.slice(0, 80),
        queue: ticket.queue.slice(0, 80),
        status: 'open',
        priority: ticket.priority,
        impact: ticket.impact || 'user',
        urgency: ticket.urgency || 'medium',
        department: (ticket.department || 'IT').slice(0, 80),
        requesterUid: user.uid,
        requesterName: ticket.requesterName.slice(0, 120),
        requesterEmail: ticket.requesterEmail.slice(0, 160),
        assigneeId: ticket.assigneeId || null,
        assetId: ticket.assetId || null,
        slaDueAt: ticket.slaDueAt,
        slaFlag: ticket.slaFlag,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        status: ticket.status,
        priority: ticket.priority,
        team: ticket.team.slice(0, 80),
        queue: ticket.queue.slice(0, 80),
        assigneeId: ticket.assigneeId || null,
        slaFlag: ticket.slaFlag,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, ticketPath);
    } catch {
      // non-fatal sync fallback
    }
  }
}

export async function mirrorAssetToFirestore(orgId: string, asset: AssetItem): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const assetPath = `workspaces/${orgId}/assets/${asset.id}`;
  try {
    const refDoc = doc(db, 'workspaces', orgId, 'assets', asset.id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        id: asset.id,
        assetCode: asset.assetCode || asset.id,
        name: asset.name.slice(0, 160),
        type: asset.type.slice(0, 64),
        serialOrTag: asset.serialOrTag.slice(0, 100),
        ownerUid: user.uid,
        ownerName: asset.ownerName.slice(0, 120),
        department: asset.department.slice(0, 80),
        status: asset.status,
        location: asset.location.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        status: asset.status,
        ownerName: asset.ownerName.slice(0, 120),
        location: asset.location.slice(0, 120),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, assetPath);
    } catch {
      // non-fatal sync fallback
    }
  }
}

export async function mirrorRequestToFirestore(orgId: string, req: CatalogRequest): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const reqPath = `workspaces/${orgId}/serviceRequests/${req.id}`;
  try {
    const refDoc = doc(db, 'workspaces', orgId, 'serviceRequests', req.id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        id: req.id,
        catalogItemId: req.catalogItemId,
        catalogItemName: req.catalogItemName.slice(0, 160),
        requesterUid: user.uid,
        requesterName: req.requesterName.slice(0, 120),
        requesterEmail: req.requesterEmail.slice(0, 160),
        department: req.department.slice(0, 80),
        justification: (req.justification || '').slice(0, 2000),
        status: 'submitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.WRITE, reqPath);
    } catch {
      // non-fatal sync fallback
    }
  }
}

export async function uploadAttachmentToFirebaseStorage(
  orgId: string,
  ticketId: string,
  file: File,
): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storageRef = ref(storage, `workspaces/${orgId}/tickets/${ticketId}/${Date.now()}_${safeName}`);
    await uploadBytes(storageRef, file);
    return await getDownloadURL(storageRef);
  } catch {
    return null;
  }
}
