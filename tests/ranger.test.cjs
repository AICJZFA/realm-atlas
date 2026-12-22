const test=require('node:test'),assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm')
const context=vm.createContext({hash32:n=>n>>>0,$:()=>({})})
for(const file of ['entities','seasons','ranger'])vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'),context)
const {Realm,Seasons,ranger}=vm.runInContext('({Realm,Seasons,ranger})',context)
function setup(data){
 const story=Realm.decode(data),sim=Seasons.create(story,17)
 const hero=ranger(sim,story,()=>{})
 return {story,sim,hero}
}
test('Thirst, flask, exploration and gear survive reloading',()=>{
 const {hero,story}=setup()
 hero.tick(150);hero.drink()
 hero.r.armor=true;hero.r.seen[7]={'3,4':1}
 const {hero:h}=setup(JSON.parse(Realm.encode(story)))
 assert.equal(h.r.flask,2);assert.equal(h.r.water,100)
 assert.equal(h.r.armor,true);assert.equal(h.r.seen[7]['3,4'],1)
})
test('Armor reduces hits, attacks respect reach and reward a single win',()=>{
 const {hero,story}=setup()
 const wolf={hp:75,root:{position:{clone:()=>({z:0,project(){this.x=this.y=this.z=0}})}}}
 hero.r.armor=true
 hero.engage(wolf,2,2,.02);hero.engage(wolf,2,2,.02)
 assert.equal(hero.r.hp,93)
 hero.engage(wolf,2,12,.02);hero.strike(false);assert.equal(wolf.hp,75)
 for(let i=0;i<2;i++){hero.tick(1);hero.engage(wolf,2,12,.02);hero.strike(true)}
 assert.equal(hero.r.kills,1);assert.equal(story.gold,24);assert.equal(hero.r.marked[2],0)
})
test('Overloaded traveler slows down and water cannot be consumed twice when full',()=>{
 const {hero,sim}=setup()
 sim.change({},{ore:15});assert.ok(hero.pace<1)
 hero.drink();assert.equal(hero.r.flask,3)
})

test('Guard spends stamina once per bite and dodge expires before it can be reused',()=>{
 const {hero,story}=setup()
 hero.block(true)
 hero.engage({},1,2,.016)
 hero.engage({},1,2,.016)
 assert.equal(hero.r.hp,100)
 assert.equal(story.energy,94)
 hero.tick(1.6)
 assert.equal(hero.dodge(),true)
 assert.equal(hero.defending,false)
 hero.engage({},1,2,.016)
 assert.equal(hero.r.hp,100)
 hero.tick(.3)
 assert.equal(hero.dodge(),false)
 hero.engage({},1,2,.016)
 assert.equal(hero.r.hp,86)
 hero.tick(1)
 assert.equal(hero.dodge(),true)
})
