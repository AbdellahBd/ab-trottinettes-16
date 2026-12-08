export type Product={id:string,name:string,category:string,detail:string,photo:string,price:number,stock:number};
export const seed:Product[]=[
{id:"city",name:"Volt City S1",category:"Trottinettes",detail:"350 W · Autonomie 30 km",photo:"city",price:69000,stock:8},
{id:"pro",name:"Volt Urban Pro",category:"Trottinettes",detail:"500 W · Autonomie 45 km",photo:"pro",price:98000,stock:4},
{id:"helmet",name:"Casque Urban",category:"Accessoires",detail:"Coque rigide · Taille réglable",photo:"helmet",price:6500,stock:12},
{id:"lock",name:"Antivol de sécurité",category:"Accessoires",detail:"Protection antivol · Pour trottinette",photo:"lock",price:3900,stock:2}];
export const money=(n:number)=>new Intl.NumberFormat("fr-DZ").format(n)+" DA";
