import { Injectable, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmationService } from '@wawjs/ngx-prime/api';
import { TranslateService } from '@wawjs/ngx-translate';

/** A page with a working copy that navigation could throw away. */
export interface UnsavedChanges {
	/** May the router go to `nextUrl`? Resolves with false to stay on the page. */
	canLeave(nextUrl: string): boolean | Promise<boolean>;
}

export const unsavedChangesGuard: CanDeactivateFn<UnsavedChanges> = (page, _route, _state, next) =>
	page.canLeave(next.url);

/**
 * Asks before unsaved changes are dropped. Provide it in the page together with ConfirmationService, and put
 * a <p-confirmdialog /> in the page's template.
 */
@Injectable()
export class UnsavedChangesDialog {
	private readonly _confirmation = inject(ConfirmationService);
	private readonly _translate = inject(TranslateService);

	/** Resolves with true when the user agrees to lose the changes. */
	confirmDiscard(): Promise<boolean> {
		return new Promise((resolve) => {
			this._confirmation.confirm({
				header: this._translate.translate('Незбережені зміни')(),
				message: this._translate.translate('Зміни не збережено. Якщо продовжити, їх буде втрачено.')(),
				icon: 'pi pi-exclamation-triangle',
				acceptLabel: this._translate.translate('Не зберігати')(),
				rejectLabel: this._translate.translate('Залишитися')(),
				acceptButtonProps: { severity: 'danger' },
				rejectButtonProps: { outlined: true },
				defaultFocus: 'reject',
				accept: () => resolve(true),
				reject: () => resolve(false),
			});
		});
	}
}
