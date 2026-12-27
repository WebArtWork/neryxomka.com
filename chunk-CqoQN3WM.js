import{n as Le}from"./chunk-CTnbZBJH.js";import{$r as bi,Ci as nf,Cr as Qb,Fi as qT,Hi as tM,Hr as Xr,In as q,Ki as uv,Kr as _H,Lr as Vn,Mr as T_,Mt as V,Nt as $n,Qi as wn,Qr as bH,Ri as qv,Sn as It,Ti as oD,Un as Cn,Ur as Xy,Ut as Js,Wi as tv,Wr as Yb,Yn as Ga,_n as z,_r as Na,ar as K_,c as m,cr as L$1,dr as M,fi as ev,ft as L,gr as N_,hi as h_,ia as za,ii as cv,jr as TH,ki as p,li as eT,nn as Xs,nr as JT,or as Kp,qi as v,sr as Ky,ta as ym,ti as c_,tr as JI,ur as Ls,ut as C,vr as Ob,wi as ni,wr as Qd,xn as I,yn as Ct,zn as AH,zr as Wa}from"./main-2GM2RCVN.js";var ke=(()=>{class t extends V{static ɵfac=(()=>{let n;return function(r){return(n||(n=ym(t)))(r||t)}})();static ɵcmp=Qd({type:t,selectors:[[``,`data-p-icon`,`minus`]],features:[Ky],decls:1,vars:0,consts:[[`d`,`M13.2222 7.77778H0.777778C0.571498 7.77778 0.373667 7.69584 0.227806 7.54998C0.0819442 7.40412 0 7.20629 0 7.00001C0 6.79373 0.0819442 6.5959 0.227806 6.45003C0.373667 6.30417 0.571498 6.22223 0.777778 6.22223H13.2222C13.4285 6.22223 13.6263 6.30417 13.7722 6.45003C13.9181 6.5959 14 6.79373 14 7.00001C14 7.20629 13.9181 7.40412 13.7722 7.54998C13.6263 7.69584 13.4285 7.77778 13.2222 7.77778Z`,`fill`,`currentColor`]],template:function(a,r){a&1&&(Kp(),tv(0,`path`,0))},encapsulation:2})}return t})();var _e=`
    
    .p-checkbox {
        position: relative;
        display: inline-flex;
        user-select: none;
        vertical-align: bottom;
        width: dt('checkbox.width');
        height: dt('checkbox.height');
    }

    .p-checkbox-input {
        cursor: pointer;
        appearance: none;
        position: absolute;
        inset-block-start: 0;
        inset-inline-start: 0;
        width: 100%;
        height: 100%;
        padding: 0;
        margin: 0;
        opacity: 0;
        z-index: 1;
        outline: 0 none;
        border: 1px solid transparent;
        border-radius: dt('checkbox.border.radius');
    }

    .p-checkbox-box {
        display: flex;
        justify-content: center;
        align-items: center;
        border-radius: dt('checkbox.border.radius');
        border: 1px solid dt('checkbox.border.color');
        background: dt('checkbox.background');
        width: dt('checkbox.width');
        height: dt('checkbox.height');
        transition:
            background dt('checkbox.transition.duration'),
            color dt('checkbox.transition.duration'),
            border-color dt('checkbox.transition.duration'),
            box-shadow dt('checkbox.transition.duration'),
            outline-color dt('checkbox.transition.duration');
        outline-color: transparent;
        box-shadow: dt('checkbox.shadow');
    }

    .p-checkbox-icon {
        transition-duration: dt('checkbox.transition.duration');
        color: dt('checkbox.icon.color');
        font-size: dt('checkbox.icon.size');
        width: dt('checkbox.icon.size');
        height: dt('checkbox.icon.size');
    }

    .p-checkbox:not(.p-disabled):has(.p-checkbox-input:hover) .p-checkbox-box {
        border-color: dt('checkbox.hover.border.color');
    }

    .p-checkbox-checked .p-checkbox-box {
        border-color: dt('checkbox.checked.border.color');
        background: dt('checkbox.checked.background');
    }

    .p-checkbox-checked .p-checkbox-icon {
        color: dt('checkbox.icon.checked.color');
    }

    .p-checkbox-checked:not(.p-disabled):has(.p-checkbox-input:hover) .p-checkbox-box {
        background: dt('checkbox.checked.hover.background');
        border-color: dt('checkbox.checked.hover.border.color');
    }

    .p-checkbox-checked:not(.p-disabled):has(.p-checkbox-input:hover) .p-checkbox-icon {
        color: dt('checkbox.icon.checked.hover.color');
    }

    .p-checkbox:not(.p-disabled):has(.p-checkbox-input:focus-visible) .p-checkbox-box {
        border-color: dt('checkbox.focus.border.color');
        box-shadow: dt('checkbox.focus.ring.shadow');
        outline: dt('checkbox.focus.ring.width') dt('checkbox.focus.ring.style') dt('checkbox.focus.ring.color');
        outline-offset: dt('checkbox.focus.ring.offset');
    }

    .p-checkbox-checked:not(.p-disabled):has(.p-checkbox-input:focus-visible) .p-checkbox-box {
        border-color: dt('checkbox.checked.focus.border.color');
    }

    .p-checkbox.p-invalid > .p-checkbox-box {
        border-color: dt('checkbox.invalid.border.color');
    }

    .p-checkbox.p-variant-filled .p-checkbox-box {
        background: dt('checkbox.filled.background');
    }

    .p-checkbox-checked.p-variant-filled .p-checkbox-box {
        background: dt('checkbox.checked.background');
    }

    .p-checkbox-checked.p-variant-filled:not(.p-disabled):has(.p-checkbox-input:hover) .p-checkbox-box {
        background: dt('checkbox.checked.hover.background');
    }

    .p-checkbox.p-disabled {
        opacity: 1;
    }

    .p-checkbox.p-disabled .p-checkbox-box {
        background: dt('checkbox.disabled.background');
        border-color: dt('checkbox.checked.disabled.border.color');
    }

    .p-checkbox.p-disabled .p-checkbox-box .p-checkbox-icon {
        color: dt('checkbox.icon.disabled.color');
    }

    .p-checkbox-sm,
    .p-checkbox-sm .p-checkbox-box {
        width: dt('checkbox.sm.width');
        height: dt('checkbox.sm.height');
    }

    .p-checkbox-sm .p-checkbox-icon {
        font-size: dt('checkbox.icon.sm.size');
        width: dt('checkbox.icon.sm.size');
        height: dt('checkbox.icon.sm.size');
    }

    .p-checkbox-lg,
    .p-checkbox-lg .p-checkbox-box {
        width: dt('checkbox.lg.width');
        height: dt('checkbox.lg.height');
    }

    .p-checkbox-lg .p-checkbox-icon {
        font-size: dt('checkbox.icon.lg.size');
        width: dt('checkbox.icon.lg.size');
        height: dt('checkbox.icon.lg.size');
    }


    /* Native checkbox directive: retain browser interaction and accessibility while using the active theme color. */
    input.p-checkbox.p-component {
        accent-color: dt('checkbox.checked.background');
        cursor: pointer;
    }

    input.p-checkbox.p-component.p-disabled,
    input.p-checkbox.p-component[readonly] {
        cursor: default;
    }

    .p-checkbox > .p-checkbox-native-icon:empty::before {
        content: '\xE2\u0153\u201C';
        color: dt('checkbox.icon.color');
        font-size: dt('checkbox.icon.size');
        line-height: 1;
    }

    .p-checkbox-checked > .p-checkbox-native-icon:empty::before {
        color: dt('checkbox.icon.checked.color');
    }

    .p-checkbox.p-disabled > .p-checkbox-native-icon:empty::before {
        color: dt('checkbox.icon.disabled.color');
    }

    .p-checkbox > .p-checkbox-native-icon > * {
        color: dt('checkbox.icon.color');
    }

    .p-checkbox-checked > .p-checkbox-native-icon > * {
        color: dt('checkbox.icon.checked.color');
    }

    .p-checkbox.p-disabled > .p-checkbox-native-icon > * {
        color: dt('checkbox.icon.disabled.color');
    }

    /* For ngx-prime */
    p-checkBox.ng-invalid.ng-dirty .p-checkbox-box,
    p-check-box.ng-invalid.ng-dirty .p-checkbox-box,
    p-checkbox.ng-invalid.ng-dirty .p-checkbox-box {
        border-color: dt('checkbox.invalid.border.color');
    }
`;var Se={root:({instance:t})=>[`p-checkbox p-component`,{"p-checkbox-checked p-highlight":t.checked,"p-disabled":t.$disabled(),"p-invalid":t.invalid(),"p-variant-filled":t.$variant()===`filled`,"p-checkbox-sm p-inputfield-sm":t.size()===`small`,"p-checkbox-lg p-inputfield-lg":t.size()===`large`}],box:`p-checkbox-box`,input:`p-checkbox-input`,icon:`p-checkbox-icon`};var fe=(()=>{class t extends z{name=`checkbox`;style=_e;classes=Se;static ɵfac=(()=>{let n;return function(r){return(n||(n=ym(t)))(r||t)}})();static ɵprov=M({token:t,factory:t.ɵfac})}return t})();var xe=new v(`CHECKBOX_INSTANCE`);var Be={provide:L,useExisting:Ls(()=>me),multi:!0};var me=(()=>{class t extends Le{componentName=`Checkbox`;hostName=Cn(``);value=Cn();binary=Cn(void 0,{transform:bi});ariaLabelledBy=Cn();ariaLabel=Cn();tabindex=Cn(void 0,{transform:qT});inputId=Cn();inputStyle=Cn();styleClass=Cn();inputClass=Cn();indeterminate=Cn(!1,{transform:bi});formControl=Cn();checkboxIcon=Cn();readonly=Cn(void 0,{transform:bi});autofocus=Cn(void 0,{transform:bi});trueValue=Cn(!0);falseValue=Cn(!1);variant=Cn();size=Cn();onChange=qv();onFocus=qv();onBlur=qv();inputViewChild=bH(`input`);get checked(){return this._indeterminate()?!1:this.binary()?this.modelValue()===this.trueValue():q(this.value(),this.modelValue())}_indeterminate=L$1(void 0);checkboxIconTemplate=_H(`icon`,{descendants:!1});templates=TH(Ct);_checkboxIconTemplate;focused=!1;_componentStyle=p(fe);bindDirectiveInstance=p(Xs,{self:!0});$pcCheckbox=p(xe,{optional:!0,skipSelf:!0})??void 0;$variant=wn(()=>this.variant()||this.config.inputStyle()||this.config.inputVariant());constructor(){super(),AH()&&console.warn('`<p-checkbox>` is deprecated and will be removed in a future major version. Use a native `<input type="checkbox" pCheckbox>` instead.'),ni(()=>{this._indeterminate.set(this.indeterminate())})}onAfterContentInit(){this.templates()?.forEach(n=>{switch(n.getType()){case`icon`:this._checkboxIconTemplate=n.template;break;case`checkboxicon`:this._checkboxIconTemplate=n.template}})}onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptms([`host`,`root`]))}updateModel(n){let a,r=this.injector.get(C,null,{optional:!0,self:!0}),k=this.formControl(),g=r&&!k?r.value:this.modelValue();this.binary()?(a=this._indeterminate()?this.trueValue():this.checked?this.falseValue():this.trueValue(),this.writeModelValue(a),this.onModelChange(a)):(this.checked||this._indeterminate()?a=g.filter(N=>!I(N,this.value())):a=g?[...g,this.value()]:[this.value()],this.onModelChange(a),this.writeModelValue(a),k&&k.setValue(a)),this._indeterminate()&&this._indeterminate.set(!1),this.onChange.emit({checked:a,originalEvent:n})}handleChange(n){this.readonly()||this.updateModel(n)}onInputFocus(n){this.focused=!0,this.onFocus.emit(n)}onInputBlur(n){this.focused=!1,this.onBlur.emit(n),this.onModelTouched()}focus(){this.inputViewChild()?.nativeElement.focus()}writeControlValue(n,a){a(n),this.cd.markForCheck()}get dataP(){return this.cn({invalid:this.invalid(),checked:this.checked,disabled:this.$disabled(),filled:this.$variant()===`filled`,[this.size()]:this.size()})}static ɵfac=function(a){return new(a||t)};static ɵcmp=(function(){let n=[`icon`],a=[`input`],r=(i,c,e)=>({checked:i,class:c,dataP:e});function k(i,c){if(i&1&&Ga(0,`span`,7),i&2){let e=c_(3);N_(e.cx(`icon`)),ev(`ngClass`,e.checkboxIcon())(`pBind`,e.ptm(`icon`)),za(`data-p`,e.dataP)}}function g(i,c){if(i&1&&(Kp(),Ga(0,`svg`,8)),i&2){let e=c_(3);N_(e.cx(`icon`)),ev(`pBind`,e.ptm(`icon`)),za(`data-p`,e.dataP)}}function N(i,c){if(i&1&&(Yb(0,k,1,5,`span`,5),Yb(1,g,1,4,`svg`,6)),i&2){let e=c_(2);Qb(e.checkboxIcon()?0:-1),JI(),Qb(e.checkboxIcon()?-1:1)}}function Ce(i,c){if(i&1&&(Kp(),Ga(0,`svg`,9)),i&2){let e=c_(2);N_(e.cx(`icon`)),ev(`pBind`,e.ptm(`icon`)),za(`data-p`,e.dataP)}}function ve(i,c){if(i&1&&(Yb(0,N,2,2),Yb(1,Ce,1,4,`svg`,4)),i&2){let e=c_();Qb(e.checked?0:-1),JI(),Qb(e._indeterminate()?1:-1)}}function ye(i,c){}function Ie(i,c){i&1&&Xy(0,ye,0,0,`ng-template`)}return Qd({type:t,selectors:[[`p-checkbox`],[`p-checkBox`],[`p-check-box`]],contentQueries:function(c,e,f){c&1&&cv(f,e.checkboxIconTemplate,n,4)(f,e.templates,Ct,4),c&2&&h_(2)},viewQuery:function(c,e){c&1&&uv(e.inputViewChild,a,5),c&2&&h_()},hostVars:6,hostBindings:function(c,e){c&2&&(za(`data-p-highlight`,e.checked)(`data-p-checked`,e.checked)(`data-p-disabled`,e.$disabled())(`data-p`,e.dataP),N_(e.cn(e.cx(`root`),e.styleClass())))},inputs:{hostName:[1,`hostName`],value:[1,`value`],binary:[1,`binary`],ariaLabelledBy:[1,`ariaLabelledBy`],ariaLabel:[1,`ariaLabel`],tabindex:[1,`tabindex`],inputId:[1,`inputId`],inputStyle:[1,`inputStyle`],styleClass:[1,`styleClass`],inputClass:[1,`inputClass`],indeterminate:[1,`indeterminate`],formControl:[1,`formControl`],checkboxIcon:[1,`checkboxIcon`],readonly:[1,`readonly`],autofocus:[1,`autofocus`],trueValue:[1,`trueValue`],falseValue:[1,`falseValue`],variant:[1,`variant`],size:[1,`size`]},outputs:{onChange:`onChange`,onFocus:`onFocus`,onBlur:`onBlur`},features:[K_([Be,fe,{provide:xe,useExisting:t},{provide:$n,useExisting:t}]),Ob([Xs]),Ky],decls:5,vars:27,consts:[[`input`,``],[`type`,`checkbox`,3,`focus`,`blur`,`change`,`checked`,`indeterminate`,`pBind`],[3,`pBind`],[4,`ngTemplateOutlet`,`ngTemplateOutletContext`],[`data-p-icon`,`minus`,3,`class`,`pBind`],[3,`class`,`ngClass`,`pBind`],[`data-p-icon`,`check`,3,`class`,`pBind`],[3,`ngClass`,`pBind`],[`data-p-icon`,`check`,3,`pBind`],[`data-p-icon`,`minus`,3,`pBind`]],template:function(c,e){c&1&&(Na(0,`input`,1,0),Wa(`focus`,function(x){return e.onInputFocus(x)})(`blur`,function(x){return e.onInputBlur(x)})(`change`,function(x){return e.handleChange(x)}),nf(),Na(2,`div`,2),Yb(3,ve,2,2),Xy(4,Ie,1,0,null,3),nf()),c&2&&(T_(e.inputStyle()),N_(e.cn(e.cx(`input`),e.inputClass())),ev(`checked`,e.checked)(`indeterminate`,!!e._indeterminate())(`pBind`,e.ptm(`input`)),za(`id`,e.inputId())(`value`,e.value())(`name`,e.name())(`tabindex`,e.tabindex())(`required`,e.required()?``:void 0)(`readonly`,e.readonly()?``:void 0)(`disabled`,e.$disabled()?``:void 0)(`aria-labelledby`,e.ariaLabelledBy())(`aria-label`,e.ariaLabel()),JI(2),N_(e.cx(`box`)),ev(`pBind`,e.ptm(`box`)),za(`data-p`,e.dataP),JI(),Qb(!e.checkboxIconTemplate()&&!e._checkboxIconTemplate?3:-1),JI(),ev(`ngTemplateOutlet`,e.checkboxIconTemplate()||e._checkboxIconTemplate)(`ngTemplateOutletContext`,eT(23,r,e.checked,e.cx(`icon`),e.dataP)))},dependencies:[oD,JT,tM,It,m,ke,Js,Xs],encapsulation:2})})()}return t})();var rt=(()=>{class t{static ɵfac=function(a){return new(a||t)};static ɵmod=Xr({type:t});static ɵinj=Vn({imports:[me,It,It]})}return t})();export{rt as n,me as t};