/** Bulk item mutations (ROUTES_SPEC §4). Task 2.4 ships `items.move`; task 4.2
 *  adds `items.trash`, `items.restore`, `items.delete` and `trash.empty`;
 *  task 4.1 adds `items.star`. Each action validates the batch, delegates the
 *  work to a service, flashes the count and redirects: drive mutations answer
 *  back on the page the user is on.
 */
import { Controller, getSessionFromContext, isSafeRedirectUrl } from '@guren/core'
import type { UserRecord } from '../../Models/User.js'
import { moveItems } from '../../Services/Move.js'
import { setStarred } from '../../Services/Images.js'
import { deleteForever, emptyTrash, restoreItems, trashItems } from '../../Services/Trash.js'

export default class ItemController extends Controller {
  async move(): Promise<Response> {
    // Defense in depth: the route already sits behind the auth middleware.
    await this.auth.userOrFail<UserRecord>()
    const { body } = this.validated('items.move')

    const result = await moveItems(body)
    const moved = result.imageCount + result.folderCount
    if (moved > 0) {
      getSessionFromContext(this.ctx)?.flash('flash', {
        success: `Moved ${moved} ${moved === 1 ? 'item' : 'items'}`,
      })
    }
    return this.redirect(redirectTargetFor(result.fromFolderId))
  }

  /** `items.star` (ROUTES_SPEC §4, task 4.1): star or unstar images in one
   *  atomic batch. Star is DB-only; nothing about a stored object changes.
   *  Redirects back to the page the request came from, so the same call works
   *  on `/files`, inside a folder and on `/starred`. */
  async star(): Promise<Response> {
    // Defense in depth: the route already sits behind the auth middleware.
    await this.auth.userOrFail<UserRecord>()
    const { body } = this.validated('items.star')

    const changed = await setStarred(body.imageIds, body.starred)
    getSessionFromContext(this.ctx)?.flash('flash', {
      success: body.starred
        ? `Starred ${changed} ${changed === 1 ? 'item' : 'items'}`
        : `Unstarred ${changed} ${changed === 1 ? 'item' : 'items'}`,
    })
    return this.redirect(this.redirectBack())
  }

  async trash(): Promise<Response> {
    await this.auth.userOrFail<UserRecord>()
    const { body } = this.validated('items.trash')
    const result = await trashItems(body)
    getSessionFromContext(this.ctx)?.flash('flash', {
      success: `Moved ${result.trashed} ${result.trashed === 1 ? 'item' : 'items'} to trash`,
    })
    return this.redirect('/files')
  }

  async restore(): Promise<Response> {
    await this.auth.userOrFail<UserRecord>()
    const { body } = this.validated('items.restore')
    const result = await restoreItems(body)
    getSessionFromContext(this.ctx)?.flash('flash', {
      success: `Restored ${result.restored} ${result.restored === 1 ? 'item' : 'items'}`,
    })
    return this.redirect('/trash')
  }

  async delete(): Promise<Response> {
    await this.auth.userOrFail<UserRecord>()
    const { body } = this.validated('items.delete')
    const result = await deleteForever(body)
    getSessionFromContext(this.ctx)?.flash('flash', {
      success: `Deleted ${result.deleted ?? 0} ${(result.deleted ?? 0) === 1 ? 'item' : 'items'} forever`,
    })
    return this.redirect('/trash')
  }

  async empty(): Promise<Response> {
    await this.auth.userOrFail<UserRecord>()
    const result = await emptyTrash()
    getSessionFromContext(this.ctx)?.flash('flash', {
      success: result.deleted && result.deleted > 0
        ? `Emptied the Trash (${result.deleted} ${result.deleted === 1 ? 'item' : 'items'})`
        : 'Trash was already empty',
    })
    return this.redirect('/trash')
  }

  /** The page the request came from, when it is safe (same origin or an
   *  app-relative path); `/files` otherwise. Never trusts a foreign Referer. */
  private redirectBack(): string {
    const referer = this.ctx.req.header('referer') ?? ''
    if (referer !== '' && isSafeRedirectUrl(referer, this.ctx.req.url)) return referer
    return '/files'
  }
}

/** Back to where the moved items were visible: their source folder, or root. */
function redirectTargetFor(folderId: number | null): string {
  return folderId === null ? '/files' : `/files/${folderId}`
}
