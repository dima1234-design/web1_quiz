part a:
ok so you need to replace the paper with a system on your pc to help the students la yshufu shu fi workshops are running w help l student enu yhjoz a seat bi available workshop .
you website ha ykun masam as follow :
1 -log in form (you can log in as admin or as a student)ha ykun eena box input username and password and a button named login or signup
2 - home page containing the workshops with a button to register bi wahde mn l workshops w kamena the student can see all workshops even if they are full
3-as a user fi ykun aandu page la yshuf fya kl l workshops li hwe msajal fyun 
w as an admin l admin fi yshuf kl l workshops w kl l students li msajlin fyun w kl l instructors 
eza tne students aam yaamlu loading la page bi nfs l waet w baad eena seat available wehs both submit a request bs wehs mnon fi yaaml booking l awal ha ykun succeeds wl tene ha ykun rejected 


part b:
POST / api/auth/signup
list all workshops : GET /API/WORKSHOPs (ha tekhud input username password role w ha trjaalna json object)

POST /api/auth/login(ha tekhud input username password w role )

GET /api/workshops ha taamlna listing la kl l workshops li eena yhun ata eza knu full



reserver a seat in a workshop hone l user byaaml select la a workshop ha yaaml clickk to register one seat  : POST / api/workshops/:id/bookings 



GET /api/my-bookings : hayde btkhale l student open their page w yshufu kl l workshops li eemel fyun registration (ha tekhud input username w userid )

GET / api/admin/overview : btkhale l admin yshuf kl l workshops wl students li eemlin fyun registration w kl l instructors 



ok so bl server.js :
eemlna express http sever aal port 3000 
w kmn eemlna end poind api btkhalina naaml check ll student name username password w role w workshop id li ha yjibun mn l sqlite 
eemlna l express.static... to serve aal html w js files 

eemlna post /api/auth/signum bi heda l file w hkina aana abl shu btekhod input w shu btrjaanla when we press the signup buton 
w kmn post .api/auth/login : same as login 
also get /api/workshops btrjaalna json object la kl l workshops hata l full ones when the user press the button view available workshops 
post / api/workshops/:id/bookings :
get api/my-bookings : btekhod l query params (ysername, userid ) w btrjaalna all the workshops that l students msajlin fya 
get /api/admin/overview : btrjaalna json object in this format :{workshops , bookings , students , instructors } ll admin dashboard 