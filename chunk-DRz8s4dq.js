import{Bi as rv,Ci as nf,Cr as Qb,Gi as uf,Hi as tM,Hr as Xr,Ii as qa,Kr as _H,Lr as Vn,Mn as _t,Mr as T_,Nt as $n,Pr as U_,Si as lf,Sn as It,Ti as oD,Tn as Lt,Un as Cn,Ur as Xy,Ut as Js,Vt as Hs,Wr as Yb,_n as z,_r as Na,ai as d_,ar as K_,cr as L,dr as M,fi as ev,gr as N_,hi as h_,ii as cv,jr as TH,ki as p,ni as cf,nn as Xs,qi as v,sr as Ky,ta as ym,ti as c_,tr as JI,vr as Ob,wi as ni,wr as Qd,xi as l_,xn as I,yn as Ct}from"./main-2GM2RCVN.js";var Ce=`
    
    .p-card {
        background: dt('card.background');
        color: dt('card.color');
        box-shadow: dt('card.shadow');
        border-radius: dt('card.border.radius');
        display: flex;
        flex-direction: column;
    }

    .p-card-caption {
        display: flex;
        flex-direction: column;
        gap: dt('card.caption.gap');
    }

    .p-card-body {
        padding: dt('card.body.padding');
        display: flex;
        flex-direction: column;
        gap: dt('card.body.gap');
    }

    .p-card-title {
        font-size: dt('card.title.font.size');
        font-weight: dt('card.title.font.weight');
    }

    .p-card-subtitle {
        color: dt('card.subtitle.color');
    }


    .p-card {
        display: block;
    }
`;var be={root:`p-card p-component`,header:`p-card-header`,body:`p-card-body`,caption:`p-card-caption`,title:`p-card-title`,subtitle:`p-card-subtitle`,content:`p-card-content`,footer:`p-card-footer`};var ae=(()=>{class a extends z{name=`card`;style=Ce;classes=be;static ɵfac=(()=>{let n;return function(D){return(n||(n=ym(a)))(D||a)}})();static ɵprov=M({token:a,factory:a.ɵfac})}return a})();var ie=new v(`CARD_INSTANCE`);var ve=(()=>{class a extends Hs{componentName=`Card`;$pcCard=p(ie,{optional:!0,skipSelf:!0})??void 0;bindDirectiveInstance=p(Xs,{self:!0});_componentStyle=p(ae);onAfterViewChecked(){this.bindDirectiveInstance.setAttrs(this.ptms([`host`,`root`]))}header=Cn();subheader=Cn();style=Cn();styleClass=Cn();headerFacet=_H(Lt);footerFacet=_H(_t);headerTemplate;titleTemplate;subtitleTemplate;contentTemplate=_H(`content`,{descendants:!1});footerTemplate;_headerTemplate;_titleTemplate;_subtitleTemplate;_contentTemplate;_footerTemplate;_style=L(null);constructor(){super(),ni(()=>{let n=this.style();I(this._style(),n)||(this._style.set(n),this.el?.nativeElement&&n&&Object.keys(n).forEach(r=>{this.el.nativeElement.style[r]=n[r]}))})}getBlockableElement(){return this.el.nativeElement}templates=TH(Ct);onAfterContentInit(){this.templates().forEach(n=>{switch(n.getType()){case`header`:this._headerTemplate=n.template;break;case`title`:this._titleTemplate=n.template;break;case`subtitle`:this._subtitleTemplate=n.template;break;case`content`:this._contentTemplate=n.template;break;case`footer`:this._footerTemplate=n.template;break;default:this._contentTemplate=n.template}})}static ɵfac=function(r){return new(r||a)};static ɵcmp=(function(){let n=[`content`],r=[`header`],D=[`title`],oe=[`subtitle`],le=[`footer`],re=[`*`,[[`p-header`]],[[`p-footer`]]],de=[`*`,`p-header`,`p-footer`];function se(t,i){t&1&&rv(0)}function pe(t,i){if(t&1&&(Na(0,`div`,1),d_(1,1),Xy(2,se,1,0,`ng-container`,2),nf()),t&2){let e=c_();N_(e.cx(`header`)),ev(`pBind`,e.ptm(`header`)),JI(2),ev(`ngTemplateOutlet`,e.headerTemplate||e._headerTemplate)}}function ce(t,i){if(t&1&&U_(0),t&2){let e=c_(2);lf(` `,e.header(),` `)}}function me(t,i){t&1&&rv(0)}function ue(t,i){if(t&1&&(Na(0,`div`,1),Yb(1,ce,1,1),Xy(2,me,1,0,`ng-container`,2),nf()),t&2){let e=c_();N_(e.cx(`title`)),ev(`pBind`,e.ptm(`title`)),JI(),Qb(e.header()&&!e._titleTemplate&&!e.titleTemplate?1:-1),JI(),ev(`ngTemplateOutlet`,e.titleTemplate||e._titleTemplate)}}function fe(t,i){if(t&1&&U_(0),t&2){let e=c_(2);lf(` `,e.subheader(),` `)}}function ge(t,i){t&1&&rv(0)}function he(t,i){if(t&1&&(Na(0,`div`,1),Yb(1,fe,1,1),Xy(2,ge,1,0,`ng-container`,2),nf()),t&2){let e=c_();N_(e.cx(`subtitle`)),ev(`pBind`,e.ptm(`subtitle`)),JI(),Qb(e.subheader()&&!e._subtitleTemplate&&!e.subtitleTemplate?1:-1),JI(),ev(`ngTemplateOutlet`,e.subtitleTemplate||e._subtitleTemplate)}}function Te(t,i){t&1&&rv(0)}function _e(t,i){t&1&&rv(0)}function ye(t,i){if(t&1&&(Na(0,`div`,1),d_(1,2),Xy(2,_e,1,0,`ng-container`,2),nf()),t&2){let e=c_();N_(e.cx(`footer`)),ev(`pBind`,e.ptm(`footer`)),JI(2),ev(`ngTemplateOutlet`,e.footerTemplate||e._footerTemplate)}}return Qd({type:a,selectors:[[`p-card`]],contentQueries:function(i,e,d){if(i&1&&(cv(d,e.headerFacet,Lt,5)(d,e.footerFacet,_t,5)(d,e.contentTemplate,n,4)(d,e.templates,Ct,4),qa(d,r,4)(d,D,4)(d,oe,4)(d,le,4)),i&2){h_(4);let s;cf(s=uf())&&(e.headerTemplate=s.first),cf(s=uf())&&(e.titleTemplate=s.first),cf(s=uf())&&(e.subtitleTemplate=s.first),cf(s=uf())&&(e.footerTemplate=s.first)}},hostVars:4,hostBindings:function(i,e){i&2&&(T_(e._style()),N_(e.cn(e.cx(`root`),e.styleClass())))},inputs:{header:[1,`header`],subheader:[1,`subheader`],style:[1,`style`],styleClass:[1,`styleClass`]},features:[K_([ae,{provide:ie,useExisting:a},{provide:$n,useExisting:a}]),Ob([Xs]),Ky],ngContentSelectors:de,decls:8,vars:11,consts:[[3,`pBind`,`class`],[3,`pBind`],[4,`ngTemplateOutlet`]],template:function(i,e){i&1&&(l_(re),Yb(0,pe,3,4,`div`,0),Na(1,`div`,1),Yb(2,ue,3,5,`div`,0),Yb(3,he,3,5,`div`,0),Na(4,`div`,1),d_(5),Xy(6,Te,1,0,`ng-container`,2),nf(),Yb(7,ye,3,4,`div`,0),nf()),i&2&&(Qb(e.headerFacet()||e.headerTemplate||e._headerTemplate?0:-1),JI(),N_(e.cx(`body`)),ev(`pBind`,e.ptm(`body`)),JI(),Qb(e.header()||e.titleTemplate||e._titleTemplate?2:-1),JI(),Qb(e.subheader()||e.subtitleTemplate||e._subtitleTemplate?3:-1),JI(),N_(e.cx(`content`)),ev(`pBind`,e.ptm(`content`)),JI(2),ev(`ngTemplateOutlet`,e.contentTemplate()||e._contentTemplate),JI(),Qb(e.footerFacet()||e.footerTemplate||e._footerTemplate?7:-1))},dependencies:[oD,tM,It,Js,Xs],encapsulation:2})})()}return a})();var Je=(()=>{class a{static ɵfac=function(r){return new(r||a)};static ɵmod=Xr({type:a});static ɵinj=Vn({imports:[ve,It,Js,It,Js]})}return a})();export{ve as n,Je as t};