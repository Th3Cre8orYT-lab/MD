// Every map has its own mission chain, built around the two buildings you can walk into.
// find: an item behind a building's inner wall · deliver: carry it between buildings
// sequence: read a note, then throw switches in that order · clear: guards inside a building
// hold: stay inside a building · door: find the hidden door
const find=(house,title,desc)=>({type:'find',house,title,desc,goal:1,label:'ITEM FOUND'});
const deliver=(from,to,title,desc)=>({type:'deliver',from,to,title,desc,goal:2,label:'DELIVERY STEPS'});
const sequence=(house,order,title,desc,points)=>({type:'sequence',house,order,title,desc,points,goal:4,label:'STEPS IN ORDER'});
const clear=(house,title,desc)=>({type:'clear',house,title,desc,goal:3,label:'GUARDS DOWN'});
const hold=(house,goal,title,desc)=>({type:'hold',house,title,desc,goal,label:'SECONDS HELD',radius:4.5});
const boss=(title,desc)=>({type:'boss',title,desc,goal:1,label:'BOSS DEFEATED'});
const spots=[[-12,-24],[12,-24],[0,30]];

// {0} and {1} become the names of the map's two buildings.
export const MAP_QUESTS={
 city:{houses:['PHARMACY','RADIO SHELTER'],quests:[
  find(0,'THE MISSING MEDICINE','Search the {0}. The medicine case is hidden behind its back wall.'),
  deliver(0,1,'SUPPLY RUN','Pick up the radio battery behind the wall in the {0}, then install it in the {1}.'),
  boss('THE STREET HUNTER','Your broadcast drew it out. Destroy the hunter to the north.')]},
 factory:{houses:['FOREMAN OFFICE','BREAK ROOM'],quests:[
  find(0,'THE FOREMAN’S KEYCARD','The keycard is behind the wall inside the {0}.'),
  sequence(1,['BLUE','RED','YELLOW'],'LOCKOUT PROCEDURE','Read the note in the {1}, then pull the three levers in its order.',spots),
  boss('THE FOREMAN','The line is locked out. Break its oversized guardian.')]},
 citadel:{houses:['ARCHIVE','SERVER VAULT'],quests:[
  sequence(0,['RED','YELLOW','BLUE'],'THE PASSPHRASE','A note in the {0} gives the order for the three pylons.',[[-10,-32],[10,-32],[0,20]]),
  hold(1,30,'COPY THE CORE','Stay inside the {1} while the memory core copies.'),
  boss('THE CITADEL WARDEN','Defeat the guardian beneath the machine-mind tower.')]},
 frost:{houses:['RESCUE CABIN','GENERATOR SHED'],quests:[
  find(0,'THE FROZEN SURVIVOR LOG','Find the survivor’s log behind the wall in the {0}.'),
  deliver(0,1,'BRING BACK THE HEAT','Take the fuel cell from the {0} to the generator in the {1}.'),
  hold(1,35,'WARM UP','Stay by the generator in the {1} until the heaters catch.'),
  boss('THE GLACIER WARDEN','The heat woke the sentinel. Destroy it.')]},
 plant:{houses:['CONTROL ROOM','PARTS LOCKUP'],quests:[
  clear(1,'BREAK INTO THE LOCKUP','Three guards are sealed in the {1}. Take them down.'),
  find(1,'THE CRUSHER OVERRIDE','With the guards gone, find the override chip behind the wall in the {1}.'),
  deliver(1,0,'STOP THE CRUSHERS','Take the override copy from the {1} to the console in the {0}.'),
  boss('THE SCRAP TITAN','Destroy the machine assembled from the plant wreckage.')]},
 lab:{houses:['SPECIMEN ROOM','DOCTOR’S OFFICE'],quests:[
  find(1,'THE DOCTOR’S NOTES','The research notes are behind the wall in the {1}.'),
  sequence(1,['YELLOW','BLUE','RED'],'PURGE SEQUENCE','Read the warning in the {1}, then run the three purge valves in order.',spots),
  clear(0,'WHAT GOT OUT','Destroy the three test subjects in the {0}.'),
  boss('THE NULL EXPERIMENT','Defeat the escaped Solver specimen.')]},
 'stalker-lab':{houses:['SECURITY POST','CONTAINMENT CELL'],quests:[
  find(0,'THE MISSING CAMERA TAPE','Find the tape behind the wall in the {0}.'),
  hold(1,40,'BAIT THE STALKER','Wait inside the {1} until it takes the bait.'),
  boss('THE STALKER','It has your scent. End it.')]},
 'forgotten-worker':{houses:['WORKER HOME','OLD WORKSHOP'],quests:[
  find(0,'A FAMILY PHOTO','Find the worker’s photo behind the wall in the {0}.'),
  deliver(1,0,'REPAIR THE MUSIC BOX','Fetch the spring from the {1} and bring it back to the {0}.'),
  boss('THE FORGOTTEN WORKER','Confront what is hiding in the outpost.')]},
 absolute:{houses:['CHAPEL','SEAL CHAMBER'],quests:[
  find(0,'THE FIRST SEAL','The seal stone is behind the wall in the {0}.'),
  clear(1,'THE KEEPERS','Defeat the three keepers in the {1}.'),
  sequence(0,['BLUE','YELLOW','RED'],'THE RITUAL IN REVERSE','Read the page in the {0}, then break the anchors in its order.',[[-12,-30],[12,-30],[0,26]]),
  boss('CYN — ABSOLUTE SOLVER','Survive Cyn’s three phases.')]}
};
export const ELLIOTT_QUESTS=[
 {type:'find',title:'THE HOUSE KEY',desc:'A key is hidden behind a wall in the library, west of the foyer.',goal:1,label:'KEY FOUND'},
 {type:'door',title:'FIND THE HIDDEN DOOR',desc:'One bookshelf in this house is really a door. No arrow this time.',goal:1,label:'DOOR OPENED'},
 boss('THE MAN IN THE HAT','He is waiting in the room behind the door.')
];
