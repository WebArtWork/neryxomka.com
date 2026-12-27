import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from '@wawjs/ngx-prime/button';
import { InputTextModule } from '@wawjs/ngx-prime/inputtext';
import { SelectButtonModule } from '@wawjs/ngx-prime/selectbutton';
import { TranslateDirective } from '@wawjs/ngx-translate';
import { PropertyShare, PropertyShareService, ShareVisibility } from '../../neryxomka/property-share.service';

/**
 * Who may see a property's 3D plan and 360° tour (property_shares in the Neryxomka Firebase): public for
 * everyone, or private for the owner and a list of user ids. Shown to the owner and admins.
 */
@Component({
	selector: 'app-listing-share',
	imports: [FormsModule, ButtonModule, InputTextModule, SelectButtonModule, TranslateDirective],
	templateUrl: './listing-share.component.html',
	styleUrl: './listing-share.component.scss',
})
export class ListingShareComponent {
	private readonly _shares = inject(PropertyShareService);

	readonly settings = input.required<PropertyShare>();
	readonly propertyId = input.required<string>();
	readonly changed = output<PropertyShare>();

	readonly busy = signal(false);
	readonly message = signal('');

	readonly visibilityOptions = [
		{ label: 'Приватно', value: 'private' },
		{ label: 'Публічно', value: 'public' },
	];

	newViewerId = '';

	async setVisibility(visibility: ShareVisibility): Promise<void> {
		await this._update(() => ({ visibility }));
	}

	async addViewer(): Promise<void> {
		const id = this.newViewerId.trim();
		if (!id || this.settings().viewers.includes(id)) return;
		if (await this._update((share) => ({ viewers: [...new Set([...share.viewers, id])] }))) this.newViewerId = '';
	}

	async removeViewer(id: string): Promise<void> {
		await this._update((share) => ({ viewers: share.viewers.filter((viewer) => viewer !== id) }));
	}

	private async _update(
		change: (share: PropertyShare) => Partial<Pick<PropertyShare, 'visibility' | 'viewers'>>,
	): Promise<boolean> {
		// every change sends the whole viewer list, so it starts from the stored one: another tab may have changed it
		if (this.busy()) return false;
		this.busy.set(true);
		this.message.set('');
		try {
			const propertyId = this.propertyId();
			const stored = await this._shares.share(propertyId);
			if (!stored.ok) throw new Error('Не вдалося прочитати налаштування доступу.');
			const share = await this._shares.update(propertyId, change(stored.value));
			if (propertyId === this.propertyId()) this.changed.emit(share);
			return true;
		} catch (error) {
			this.message.set(String((error as Error)?.message ?? error));
			return false;
		} finally {
			this.busy.set(false);
		}
	}
}
