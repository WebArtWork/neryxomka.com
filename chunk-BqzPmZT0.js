import{n as Le}from"./chunk-CTnbZBJH.js";import{o as be}from"./chunk-CDwcTMAj.js";import{$r as bi,Ar as Sv,Bi as rv,Br as X_,Ci as nf,Cr as Qb,Ei as oT,Fi as qT,Fr as Up,Gi as uf,Hi as tM,Hn as BS,Hr as Xr,Ii as qa,Kr as _H,Lr as Vn,Nt as $n,Pr as U_,Qi as wn,Ri as qv,Sn as It,Ti as oD,Ui as t_,Un as Cn,Ur as Xy,Ut as Js,Wr as Yb,Yn as Ga,Yr as a_,_n as z,_r as Na,_t as Tn,ar as K_,bi as jp,bn as E,bt as en,dr as M,dt as Fn,fi as ev,ft as L,gr as N_,hi as h_,ia as za,ii as cv,jr as TH,ki as p,ni as cf,nn as Xs,qi as v,rr as J_,sr as Ky,ta as ym,ti as c_,tr as JI,ui as e_,ur as Ls,vr as Ob,wr as Qd,xn as I,yi as jS,yn as Ct,zn as AH,zr as Wa}from"./main-2GM2RCVN.js";var je=`
    
    .p-togglebutton {
        display: inline-flex;
        cursor: pointer;
        user-select: none;
        overflow: hidden;
        position: relative;
        color: dt('togglebutton.color');
        background: dt('togglebutton.background');
        border: 1px solid dt('togglebutton.border.color');
        padding: dt('togglebutton.padding');
        font-size: 1rem;
        font-family: inherit;
        font-feature-settings: inherit;
        transition:
            background dt('togglebutton.transition.duration'),
            color dt('togglebutton.transition.duration'),
            border-color dt('togglebutton.transition.duration'),
            outline-color dt('togglebutton.transition.duration'),
            box-shadow dt('togglebutton.transition.duration');
        border-radius: dt('togglebutton.border.radius');
        outline-color: transparent;
        font-weight: dt('togglebutton.font.weight');
    }

    .p-togglebutton-content {
        display: inline-flex;
        flex: 1 1 auto;
        align-items: center;
        justify-content: center;
        gap: dt('togglebutton.gap');
        padding: dt('togglebutton.content.padding');
        background: transparent;
        border-radius: dt('togglebutton.content.border.radius');
        transition:
            background dt('togglebutton.transition.duration'),
            color dt('togglebutton.transition.duration'),
            border-color dt('togglebutton.transition.duration'),
            outline-color dt('togglebutton.transition.duration'),
            box-shadow dt('togglebutton.transition.duration');
    }

    .p-togglebutton:not(:disabled):not(.p-togglebutton-checked):hover {
        background: dt('togglebutton.hover.background');
        color: dt('togglebutton.hover.color');
    }

    .p-togglebutton.p-togglebutton-checked {
        background: dt('togglebutton.checked.background');
        border-color: dt('togglebutton.checked.border.color');
        color: dt('togglebutton.checked.color');
    }

    .p-togglebutton-checked .p-togglebutton-content {
        background: dt('togglebutton.content.checked.background');
        box-shadow: dt('togglebutton.content.checked.shadow');
    }

    .p-togglebutton:focus-visible {
        box-shadow: dt('togglebutton.focus.ring.shadow');
        outline: dt('togglebutton.focus.ring.width') dt('togglebutton.focus.ring.style') dt('togglebutton.focus.ring.color');
        outline-offset: dt('togglebutton.focus.ring.offset');
    }

    .p-togglebutton.p-invalid {
        border-color: dt('togglebutton.invalid.border.color');
    }

    .p-togglebutton:disabled {
        opacity: 1;
        cursor: default;
        background: dt('togglebutton.disabled.background');
        border-color: dt('togglebutton.disabled.border.color');
        color: dt('togglebutton.disabled.color');
    }

    .p-togglebutton-label,
    .p-togglebutton-icon {
        position: relative;
        transition: none;
    }

    .p-togglebutton-icon {
        color: dt('togglebutton.icon.color');
    }

    .p-togglebutton:not(:disabled):not(.p-togglebutton-checked):hover .p-togglebutton-icon {
        color: dt('togglebutton.icon.hover.color');
    }

    .p-togglebutton.p-togglebutton-checked .p-togglebutton-icon {
        color: dt('togglebutton.icon.checked.color');
    }

    .p-togglebutton:disabled .p-togglebutton-icon {
        color: dt('togglebutton.icon.disabled.color');
    }

    .p-togglebutton-sm {
        padding: dt('togglebutton.sm.padding');
        font-size: dt('togglebutton.sm.font.size');
    }

    .p-togglebutton-sm .p-togglebutton-content {
        padding: dt('togglebutton.content.sm.padding');
    }

    .p-togglebutton-lg {
        padding: dt('togglebutton.lg.padding');
        font-size: dt('togglebutton.lg.font.size');
    }

    .p-togglebutton-lg .p-togglebutton-content {
        padding: dt('togglebutton.content.lg.padding');
    }

    .p-togglebutton-fluid {
        width: 100%;
    }


    /* For ngx-prime (iconPos) */
    .p-togglebutton-icon-right {
        order: 1;
    }

    .p-togglebutton.ng-invalid.ng-dirty {
        border-color: dt('togglebutton.invalid.border.color');
    }
`;var Ge=n=>typeof n.checked==`function`?n.checked():n.checked;var Qe={root:({instance:n})=>[`p-togglebutton p-component`,{"p-togglebutton-checked":Ge(n),"p-invalid":n.invalid(),"p-disabled":n.$disabled(),"p-togglebutton-sm p-inputfield-sm":n.size()===`small`,"p-togglebutton-lg p-inputfield-lg":n.size()===`large`,"p-togglebutton-fluid":n.fluid()}],content:`p-togglebutton-content`,icon:`p-togglebutton-icon`,iconLeft:`p-togglebutton-icon-left`,iconRight:`p-togglebutton-icon-right`,label:`p-togglebutton-label`};var le=(()=>{class n extends z{name=`togglebutton`;style=je;classes=Qe;static ɵfac=(()=>{let t;return function(s){return(t||(t=ym(n)))(s||n)}})();static ɵprov=M({token:n,factory:n.ɵfac})}return n})();var Ee=new v(`TOGGLEBUTTON_INSTANCE`);var Ye={provide:L,useExisting:Ls(()=>se),multi:!0};var se=(()=>{class n extends Le{componentName=`ToggleButton`;nbsp=`\xA0`;$pcToggleButton=p(Ee,{optional:!0,skipSelf:!0})??void 0;bindDirectiveInstance=p(Xs,{self:!0});onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptms([`host`,`root`]))}constructor(){super(),AH()&&console.warn("`<p-togglebutton>` is deprecated and will be removed in a future major version. Use a native `<button pToggleButton>` instead.")}onKeyDown(t){switch(t.code){case`Enter`:this.toggle(t),t.preventDefault();break;case`Space`:this.toggle(t),t.preventDefault()}}toggle(t){!this.$disabled()&&!(this.allowEmpty()===!1&&this.checked)&&(this.checked=!this.checked,this.writeModelValue(this.checked),this.onModelChange(this.checked),this.onModelTouched(),this.onChange.emit({originalEvent:t,checked:this.checked}),this.cd.markForCheck())}onLabel=Cn(`Yes`);offLabel=Cn(`No`);onIcon=Cn();offIcon=Cn();ariaLabel=Cn();ariaLabelledBy=Cn();styleClass=Cn();inputId=Cn();tabindex=Cn(0,{transform:qT});iconPos=Cn(`left`);autofocus=Cn(void 0,{transform:bi});size=Cn();allowEmpty=Cn();fluid=Cn(void 0,{transform:bi});onChange=qv();iconTemplate=_H(`icon`,{descendants:!1});contentTemplate=_H(`content`,{descendants:!1});templates=TH(Ct);checked=!1;onInit(){(this.checked===null||this.checked===void 0)&&(this.checked=!1)}_componentStyle=p(le);onBlur(){this.onModelTouched()}get hasOnLabel(){return this.onLabel()&&this.onLabel().length>0}get hasOffLabel(){return this.offLabel()&&this.offLabel().length>0}get active(){return this.checked===!0}_iconTemplate;_contentTemplate;onAfterContentInit(){this.templates().forEach(t=>{switch(t.getType()){case`icon`:this._iconTemplate=t.template;break;case`content`:this._contentTemplate=t.template;break;default:this._contentTemplate=t.template}})}writeControlValue(t,a){this.checked=t,a(t),this.cd.markForCheck()}get dataP(){return this.cn({checked:this.active,invalid:this.invalid(),[this.size()]:this.size()})}static ɵfac=function(a){return new(a||n)};static ɵcmp=(function(){let t=[`icon`],a=[`content`],s=i=>({$implicit:i});function d(i,o){i&1&&rv(0)}function c(i,o){if(i&1&&Ga(0,`span`,0),i&2){let e=c_(3);N_(e.cn(e.cx(`icon`),e.checked?e.onIcon():e.offIcon(),e.iconPos()===`left`?e.cx(`iconLeft`):e.cx(`iconRight`))),ev(`pBind`,e.ptm(`icon`))}}function m(i,o){if(i&1&&Yb(0,c,1,3,`span`,2),i&2){let e=c_(2);Qb(e.onIcon()||e.offIcon()?0:-1)}}function _(i,o){i&1&&rv(0)}function u(i,o){if(i&1&&Xy(0,_,1,0,`ng-container`,1),i&2){let e=c_(2);ev(`ngTemplateOutlet`,e.iconTemplate()||e._iconTemplate)(`ngTemplateOutletContext`,X_(2,s,e.checked))}}function r(i,o){if(i&1&&(Yb(0,m,1,1)(1,u,1,4,`ng-container`),Na(2,`span`,0),U_(3),nf()),i&2){let e=c_();Qb(e.iconTemplate()?1:0),JI(2),N_(e.cx(`label`)),ev(`pBind`,e.ptm(`label`)),JI(),Sv(e.checked?e.hasOnLabel?e.onLabel():e.nbsp:e.hasOffLabel?e.offLabel():e.nbsp)}}return Qd({type:n,selectors:[[`p-toggleButton`],[`p-togglebutton`],[`p-toggle-button`]],contentQueries:function(o,e,g){o&1&&cv(g,e.iconTemplate,t,4)(g,e.contentTemplate,a,4)(g,e.templates,Ct,4),o&2&&h_(3)},hostVars:13,hostBindings:function(o,e){o&1&&Wa(`keydown`,function(I){return e.onKeyDown(I)})(`click`,function(I){return e.toggle(I)}),o&2&&(za(`aria-labelledby`,e.ariaLabelledBy())(`aria-label`,e.ariaLabel())(`aria-pressed`,e.checked?`true`:`false`)(`aria-disabled`,e.$disabled()||null)(`aria-invalid`,e.invalid()||null)(`role`,`button`)(`tabindex`,e.tabindex()!==void 0?e.tabindex():e.$disabled()?-1:0)(`data-pc-name`,`togglebutton`)(`data-p-checked`,e.active)(`data-p-disabled`,e.$disabled())(`data-p`,e.dataP),N_(e.cn(e.cx(`root`),e.styleClass())))},inputs:{onLabel:[1,`onLabel`],offLabel:[1,`offLabel`],onIcon:[1,`onIcon`],offIcon:[1,`offIcon`],ariaLabel:[1,`ariaLabel`],ariaLabelledBy:[1,`ariaLabelledBy`],styleClass:[1,`styleClass`],inputId:[1,`inputId`],tabindex:[1,`tabindex`],iconPos:[1,`iconPos`],autofocus:[1,`autofocus`],size:[1,`size`],allowEmpty:[1,`allowEmpty`],fluid:[1,`fluid`]},outputs:{onChange:`onChange`},features:[K_([Ye,le,{provide:Ee,useExisting:n},{provide:$n,useExisting:n}]),Ob([be,Xs]),Ky],decls:3,vars:9,consts:[[3,`pBind`],[4,`ngTemplateOutlet`,`ngTemplateOutletContext`],[3,`class`,`pBind`]],template:function(o,e){o&1&&(Na(0,`span`,0),Xy(1,d,1,0,`ng-container`,1),Yb(2,r,4,5),nf()),o&2&&(N_(e.cx(`content`)),ev(`pBind`,e.ptm(`content`)),za(`data-p`,e.dataP),JI(),ev(`ngTemplateOutlet`,e.contentTemplate()||e._contentTemplate)(`ngTemplateOutletContext`,X_(7,s,e.checked)),JI(),Qb(e.contentTemplate()?-1:2))},dependencies:[oD,tM,It,Js,Xs],encapsulation:2})})()}return n})();var Je=`
    
    .p-selectbutton {
        display: inline-flex;
        user-select: none;
        vertical-align: bottom;
        outline-color: transparent;
        border-radius: dt('selectbutton.border.radius');
    }

    .p-selectbutton .p-togglebutton {
        border-radius: 0;
        border-width: 1px 1px 1px 0;
    }

    .p-selectbutton .p-togglebutton:focus-visible {
        position: relative;
        z-index: 1;
    }

    .p-selectbutton .p-togglebutton:first-child {
        border-inline-start-width: 1px;
        border-start-start-radius: dt('selectbutton.border.radius');
        border-end-start-radius: dt('selectbutton.border.radius');
    }

    .p-selectbutton .p-togglebutton:last-child {
        border-start-end-radius: dt('selectbutton.border.radius');
        border-end-end-radius: dt('selectbutton.border.radius');
    }

    .p-selectbutton.p-invalid {
        outline: 1px solid dt('selectbutton.invalid.border.color');
        outline-offset: 0;
    }

    .p-selectbutton-fluid {
        width: 100%;
    }
    
    .p-selectbutton-fluid .p-togglebutton {
        flex: 1 1 0;
    }


    /* For ngx-prime */
    .p-selectbutton.ng-invalid.ng-dirty {
        outline: 1px solid dt('selectbutton.invalid.border.color');
        outline-offset: 0;
    }
`;var We={root:({instance:n})=>[`p-selectbutton p-component`,{"p-invalid":n.invalid(),"p-disabled":n.$disabled(),"p-selectbutton-fluid":n.fluid()}]};var Ne=(()=>{class n extends z{name=`selectbutton`;style=Je;classes=We;static ɵfac=(()=>{let t;return function(s){return(t||(t=ym(n)))(s||n)}})();static ɵprov=M({token:n,factory:n.ɵfac})}return n})();var Oe=new v(`SELECTBUTTON_INSTANCE`);var Xe={provide:L,useExisting:Ls(()=>xe),multi:!0};var xe=(()=>{class n extends Le{componentName=`SelectButton`;constructor(){super(),AH()&&console.warn("`<p-selectbutton>` is deprecated and will be removed in a future major version. Use the native `pSelectButton`/`pSelectButtonOption` directives instead.")}options=Cn();optionLabel=Cn();optionValue=Cn();optionDisabled=Cn();unselectable=Cn(!1,{transform:bi});tabindex=Cn(0,{transform:qT});multiple=Cn(void 0,{transform:bi});allowEmpty=Cn(!0,{transform:bi});styleClass=Cn();ariaLabelledBy=Cn();ariaLabel=Cn();dataKey=Cn();autofocus=Cn(void 0,{transform:bi});size=Cn();fluid=Cn(void 0,{transform:bi});onOptionClick=qv();onChange=qv();itemTemplate;_itemTemplate;role=wn(()=>this.multiple()?`group`:`radiogroup`);get equalityKey(){return this.optionValue()?null:this.dataKey()}value;focusedIndex=0;_componentStyle=p(Ne);$pcSelectButton=p(Oe,{optional:!0,skipSelf:!0})??void 0;bindDirectiveInstance=p(Xs,{self:!0});onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptms([`host`,`root`]))}getAllowEmpty(){return this.unselectable()?!1:this.multiple()?this.allowEmpty()||this.value?.length!==1:this.allowEmpty()}getOptionLabel(t){let a=this.optionLabel();return a?E(t,a):t.label!=null?t.label:t}getOptionValue(t){let a=this.optionValue();return a?E(t,a):this.optionLabel()||t.value===void 0?t:t.value}isOptionDisabled(t){let a=this.optionDisabled();return a?E(t,a):t.disabled!==void 0?t.disabled:!1}onOptionSelect(t,a,s){if(this.$disabled()||this.isOptionDisabled(a))return;let d=this.isSelected(a);if(d&&this.unselectable())return;let c=this.getOptionValue(a),m;if(this.multiple())d?m=this.value.filter(_=>!I(_,c,this.equalityKey||void 0)):m=this.value?[...this.value,c]:[c];else{if(d&&!this.allowEmpty())return;m=d?null:c}this.focusedIndex=s,this.value=m,this.writeModelValue(this.value),this.onModelChange(this.value),this.onChange.emit({originalEvent:t,value:this.value}),this.onOptionClick.emit({originalEvent:t,option:a,index:s})}changeTabIndexes(t,a){let s,d;for(let c=0;c<=this.el.nativeElement.children.length-1;c++)this.el.nativeElement.children[c].getAttribute(`tabindex`)===`0`&&(s={elem:this.el.nativeElement.children[c],index:c});a===`prev`?s.index===0?d=this.el.nativeElement.children.length-1:d=s.index-1:s.index===this.el.nativeElement.children.length-1?d=0:d=s.index+1,this.focusedIndex=d,this.el.nativeElement.children[d].focus()}onFocus(t,a){this.focusedIndex=a}onBlur(){this.onModelTouched()}removeOption(t){this.value=this.value.filter(a=>!I(a,this.getOptionValue(t),this.dataKey()))}isSelected(t){let a=!1,s=this.getOptionValue(t);if(this.multiple()){if(this.value&&Array.isArray(this.value)){for(let d of this.value)if(I(d,s,this.dataKey())){a=!0;break}}}else a=I(this.getOptionValue(t),this.value,this.equalityKey||void 0);return a}templates=TH(Ct);onAfterContentInit(){this.templates().forEach(t=>{t.getType()===`item`&&(this._itemTemplate=t.template)})}writeControlValue(t,a){this.value=t,a(this.value),this.cd.markForCheck()}get dataP(){return this.cn({invalid:this.invalid()})}static ɵfac=function(a){return new(a||n)};static ɵcmp=(function(){let t=[`item`],a=(u,r)=>({$implicit:u,index:r});function s(u,r){return this.getOptionLabel(r)}function d(u,r){u&1&&rv(0)}function c(u,r){if(u&1&&Xy(0,d,1,0,`ng-container`,3),u&2){let i=c_(2),o=i.$implicit,e=i.$index,g=c_();ev(`ngTemplateOutlet`,g.itemTemplate||g._itemTemplate)(`ngTemplateOutletContext`,J_(2,a,o,e))}}function m(u,r){u&1&&Xy(0,c,1,5,`ng-template`,null,0,oT)}function _(u,r){if(u&1){let i=a_();Na(0,`p-togglebutton`,2),jS(),Wa(`onChange`,function(e){let g=jp(i),I=g.$implicit,we=g.$index,Fe=c_();return Up(Fe.onOptionSelect(e,I,we))}),Yb(1,m,2,0),nf()}if(u&2){let i=r.$implicit,o=c_();ev(`autofocus`,o.autofocus())(`styleClass`,o.styleClass())(`ngModel`,o.isSelected(i))(`onLabel`,o.getOptionLabel(i))(`offLabel`,o.getOptionLabel(i))(`disabled`,o.$disabled()||o.isOptionDisabled(i))(`allowEmpty`,o.getAllowEmpty())(`size`,o.size())(`fluid`,o.fluid())(`pt`,o.ptm(`pcToggleButton`))(`unstyled`,o.unstyled()),BS(),JI(),Qb(o.itemTemplate||o._itemTemplate?1:-1)}}return Qd({type:n,selectors:[[`p-selectButton`],[`p-selectbutton`],[`p-select-button`]],contentQueries:function(r,i,o){if(r&1&&(cv(o,i.templates,Ct,4),qa(o,t,4)),r&2){h_();let e;cf(e=uf())&&(i.itemTemplate=e.first)}},hostVars:6,hostBindings:function(r,i){r&2&&(za(`role`,i.role())(`aria-label`,i.ariaLabel()||null)(`aria-labelledby`,i.ariaLabelledBy()||null)(`data-p`,i.dataP),N_(i.cx(`root`)))},inputs:{options:[1,`options`],optionLabel:[1,`optionLabel`],optionValue:[1,`optionValue`],optionDisabled:[1,`optionDisabled`],unselectable:[1,`unselectable`],tabindex:[1,`tabindex`],multiple:[1,`multiple`],allowEmpty:[1,`allowEmpty`],styleClass:[1,`styleClass`],ariaLabelledBy:[1,`ariaLabelledBy`],ariaLabel:[1,`ariaLabel`],dataKey:[1,`dataKey`],autofocus:[1,`autofocus`],size:[1,`size`],fluid:[1,`fluid`]},outputs:{onOptionClick:`onOptionClick`,onChange:`onChange`},features:[K_([Xe,Ne,{provide:Oe,useExisting:n},{provide:$n,useExisting:n}]),Ob([Xs]),Ky],decls:2,vars:0,consts:[[`content`,``],[3,`autofocus`,`styleClass`,`ngModel`,`onLabel`,`offLabel`,`disabled`,`allowEmpty`,`size`,`fluid`,`pt`,`unstyled`],[3,`onChange`,`autofocus`,`styleClass`,`ngModel`,`onLabel`,`offLabel`,`disabled`,`allowEmpty`,`size`,`fluid`,`pt`,`unstyled`],[4,`ngTemplateOutlet`,`ngTemplateOutletContext`]],template:function(r,i){r&1&&e_(0,_,2,12,`p-togglebutton`,1,s,!0),r&2&&t_(i.options())},dependencies:[se,Tn,Fn,en,oD,tM,It,Js],encapsulation:2})})()}return n})();var Pt=(()=>{class n{static ɵfac=function(a){return new(a||n)};static ɵmod=Xr({type:n});static ɵinj=Vn({imports:[xe,It,It]})}return n})();export{xe as n,Pt as t};