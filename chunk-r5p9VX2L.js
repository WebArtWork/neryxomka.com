import{t as V$1}from"./chunk-BdN6H0ud.js";import{$r as bi,Hr as Xr,Lr as Vn,Nn as d,Nt as $n,Qi as wn,Un as Cn,Vt as Hs,_n as z,ar as K_,cr as L,dr as M,gr as N_,ia as za,ki as p,lr as Le,nn as Xs,qi as v,sr as Ky,ta as ym,ut as C$1,vr as Ob,wi as ni,zr as Wa}from"./main-2GM2RCVN.js";var C=(()=>{class t extends Hs{modelValue=L(void 0);$filled=wn(()=>d(this.modelValue()));writeModelValue(e){this.modelValue.set(e)}static ɵfac=(()=>{let e;return function(d){return(e||(e=ym(t)))(d||t)}})();static ɵdir=Le({type:t,features:[Ky]})}return t})();var U=`
    
    .p-inputtext {
        font-family: inherit;
        font-feature-settings: inherit;
        font-size: 1rem;
        color: dt('inputtext.color');
        background: dt('inputtext.background');
        padding-block: dt('inputtext.padding.y');
        padding-inline: dt('inputtext.padding.x');
        border: 1px solid dt('inputtext.border.color');
        transition:
            background dt('inputtext.transition.duration'),
            color dt('inputtext.transition.duration'),
            border-color dt('inputtext.transition.duration'),
            outline-color dt('inputtext.transition.duration'),
            box-shadow dt('inputtext.transition.duration');
        appearance: none;
        border-radius: dt('inputtext.border.radius');
        outline-color: transparent;
        box-shadow: dt('inputtext.shadow');
    }

    .p-inputtext:enabled:hover {
        border-color: dt('inputtext.hover.border.color');
    }

    .p-inputtext:enabled:focus {
        border-color: dt('inputtext.focus.border.color');
        box-shadow: dt('inputtext.focus.ring.shadow');
        outline: dt('inputtext.focus.ring.width') dt('inputtext.focus.ring.style') dt('inputtext.focus.ring.color');
        outline-offset: dt('inputtext.focus.ring.offset');
    }

    .p-inputtext.p-invalid {
        border-color: dt('inputtext.invalid.border.color');
    }

    .p-inputtext.p-variant-filled {
        background: dt('inputtext.filled.background');
    }

    .p-inputtext.p-variant-filled:enabled:hover {
        background: dt('inputtext.filled.hover.background');
    }

    .p-inputtext.p-variant-filled:enabled:focus {
        background: dt('inputtext.filled.focus.background');
    }

    .p-inputtext:disabled {
        opacity: 1;
        background: dt('inputtext.disabled.background');
        color: dt('inputtext.disabled.color');
    }

    .p-inputtext::placeholder {
        color: dt('inputtext.placeholder.color');
    }

    .p-inputtext.p-invalid::placeholder {
        color: dt('inputtext.invalid.placeholder.color');
    }

    .p-inputtext-sm {
        font-size: dt('inputtext.sm.font.size');
        padding-block: dt('inputtext.sm.padding.y');
        padding-inline: dt('inputtext.sm.padding.x');
    }

    .p-inputtext-lg {
        font-size: dt('inputtext.lg.font.size');
        padding-block: dt('inputtext.lg.padding.y');
        padding-inline: dt('inputtext.lg.padding.x');
    }

    .p-inputtext-fluid {
        width: 100%;
    }


    /* For ngx-prime */
   .p-inputtext.ng-invalid.ng-dirty {
        border-color: dt('inputtext.invalid.border.color');
    }

    .p-inputtext.ng-invalid.ng-dirty::placeholder {
        color: dt('inputtext.invalid.placeholder.color');
    }
`;var V={root:({instance:t})=>[`p-inputtext p-component`,{"p-filled":t.$filled(),"p-inputtext-sm":t.pSize()===`small`,"p-inputtext-lg":t.pSize()===`large`,"p-invalid":t.invalid(),"p-variant-filled":t.$variant()===`filled`,"p-inputtext-fluid":t.hasFluid}]};var P=(()=>{class t extends z{name=`inputtext`;style=U;classes=V;static ɵfac=(()=>{let e;return function(d){return(e||(e=ym(t)))(d||t)}})();static ɵprov=M({token:t,factory:t.ɵfac})}return t})();var w=new v(`INPUTTEXT_INSTANCE`);var nt=(()=>{class t extends C{componentName=`InputText`;hostName=Cn(``);ptInputText=Cn();pInputTextPT=Cn();pInputTextUnstyled=Cn();bindDirectiveInstance=p(Xs,{self:!0});$pcInputText=p(w,{optional:!0,skipSelf:!0})??void 0;ngControl=p(C$1,{optional:!0,self:!0});pcFluid=p(V$1,{optional:!0,host:!0,skipSelf:!0});pSize=Cn();variant=Cn();fluid=Cn(void 0,{transform:bi});invalid=Cn(void 0,{transform:bi});$variant=wn(()=>this.variant()||this.config.inputStyle()||this.config.inputVariant());_componentStyle=p(P);constructor(){super(),ni(()=>{let e=this.ptInputText()||this.pInputTextPT();e&&this.directivePT.set(e)}),ni(()=>{this.pInputTextUnstyled()&&this.directiveUnstyled.set(this.pInputTextUnstyled())})}onAfterViewInit(){this.writeModelValue(this.ngControl?.value??this.el.nativeElement.value),this.cd.detectChanges()}onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptm(`root`))}onDoCheck(){this.writeModelValue(this.ngControl?.value??this.el.nativeElement.value)}onInput(){this.writeModelValue(this.ngControl?.value??this.el.nativeElement.value)}get hasFluid(){return this.fluid()??!!this.pcFluid}get dataP(){return this.cn({invalid:this.invalid(),fluid:this.hasFluid,filled:this.$variant()===`filled`,[this.pSize()]:this.pSize()})}static ɵfac=function(i){return new(i||t)};static ɵdir=Le({type:t,selectors:[[``,`pInputText`,``]],hostVars:4,hostBindings:function(i,d){i&1&&Wa(`input`,function(){return d.onInput()}),i&2&&(za(`data-p`,d.dataP)(`aria-invalid`,d.invalid()||null),N_(d.cx(`root`)))},inputs:{hostName:[1,`hostName`],ptInputText:[1,`ptInputText`],pInputTextPT:[1,`pInputTextPT`],pInputTextUnstyled:[1,`pInputTextUnstyled`],pSize:[1,`pSize`],variant:[1,`variant`],fluid:[1,`fluid`],invalid:[1,`invalid`]},features:[K_([P,{provide:w,useExisting:t},{provide:$n,useExisting:t}]),Ob([Xs]),Ky]})}return t})();var it=(()=>{class t{static ɵfac=function(i){return new(i||t)};static ɵmod=Xr({type:t});static ɵinj=Vn({})}return t})();export{it as n,nt as r,C as t};