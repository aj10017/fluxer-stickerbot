import { Client, Events } from '@fluxerjs/core';
import * as fs from 'fs';
import * as fsp from 'node:fs/promises';
import * as util from 'util';
import {setTimeout} from 'timers/promises';
import * as path from 'path';
import { arrayBuffer } from 'node:stream/consumers';
import { resolve } from 'node:dns';
import express from 'express';
import * as uid from 'uid/secure';
import * as ws from 'ws';
import * as crypto from 'crypto';

//set up new websocket server
const wss = new ws.WebSocketServer({port:8081});

//set up sticker path
const sp = "./stickers/";

//create new fluxerjs client.
const client = new Client({
	//rest: { api: 'https://custom.fluxer.instance/api' }, //<- uncomment this to set a custom instance URL
});

//fluxer bot token, obtained when creating a bot application in the fluxer client.
const FLUXER_BOT_TOKEN="";

//auth key for the web ui. Set this to a random value, this is needed to make changes to sticker packs through the web ui
const authkey = "";

client.on(Events.Ready, () => {
  console.log(`Logged in as ${client.user?.username}`);
});

await client.login(FLUXER_BOT_TOKEN);

//get a list of directories (sticker packs)
async function getDirs(srcpath){
	return new Promise(async function (resolve,reject){
		try{
			resolve (await fsp.readdir(srcpath));
		} catch (err){
			console.log(err);
		}
	});
}

//convert an image file to base64 and return its string
async function imageToBase64(dir,file){
	try{
		const f = await fsp.readFile(dir+file,{});
		const buf = Buffer.from(f);
		return buf.toString('base64');
	} catch (err) {

	}
}

//write an update sticker map to disk.
async function writeMap(dir,map){
	const t = Object.keys(map).sort().reduce((obj,key) => {
		obj[key]=map[key];
		return obj;
	},{});
	fs.writeFile("./"+dir+"/map.json",JSON.stringify(t, null, 4),{ flag: 'w+' },err => {
		if (err) {
		} else {
  		}
	});
}

//load a json file from disk.
async function load(dir,file){
	const fd = './'+dir+'/'+file;
	try {
		const data = await fsp.readFile(fd, {encoding: 'utf8'});
		return JSON.parse(data);
	} catch (err) {
		console.error("Did not find a valid map. A new one will be generated.");
		return JSON.parse('{}');
	}
}

/*
get all image files from a specific pack, or all packs if none are specified. Iterate through each file, or until the specified depth is reached.
Each file will be read and a base64 string will be generated. Valid file formats are .png, .webp, and .gif. If its a .gif, set the animated flag to true.
Load the map.json index for the pack. If this exists, set the sticker name to the indexed name. This lets us overwrite the names when sending the stickers to fluxer (for searching by emoji, for example).
a sticker object is created using either the file name or map index. The description is set to a simplified full path and file name.
once all sticker objects are loaded, resolve this promise and return the array of stickers.
*/
async function prep(pack=undefined,depth=0){
	return new Promise(async function(resolve, reject){
		var arr = [];
		var dirres = await getDirs(sp);
		var dirs = dirres;
		if (pack!=undefined && dirres.indexOf(pack)==-1){
			console.log("cant find pack "+pack);
			reject(undefined);
		}
		if (pack!=undefined && dirres.indexOf(pack)>=0){dirs=[pack]} //if a pack is specified, empty array and make the only entry the specified pack.
		for (const dir of dirs){
			const fd = "./stickers/"+dir;
			try {
				const files = await fsp.readdir(fd);
				const map = await load(fd,"map.json");
				var fcount=0;
				var count=0;
				for (const file of files) {
					if (file.slice(-4)==".png" || file.slice(-4)=="webp" || file.slice(-4)==".gif"){fcount++;}
				}
				for (const file of files) {
					const ext = file.split('.')[1];
					if (ext == "png" || ext == "webp" || ext == "gif"){
						const i = await imageToBase64(fd+"/",file);
						count++;
						var anim = false;
						if (ext == "gif"){anim=true;}
						var id;
						try{
							id = parseInt(file.split('-')[1].split('.')[0]);
						} catch (err) {
							console.log("Can't parse "+ file +". Please ensure there is a - between the name and the ID number, ex: example-001.png");
							break;
						}
						var t = dir+"-"+id;
						if (map[id]!=undefined && map[id].length > 0){t=map[id];}
						if (map[id]==undefined){map[id]="";}
						const data = {name: t,image: i,description: fd+"/..."+id,tags:[dir],animated:anim,index:count};
						arr.push(data);
						if (depth > 0 && count == depth){
							resolve(arr);
							break;
						}
						if (count == fcount){writeMap(fd,map);}
					}
				}
			} catch (err) {
				console.log(err);
			}
		}
		resolve(arr);
	});
}
/*
request an array of sticker objects from the defined pack, or all stickers.
Once received, iterate over the list and compare them to the existing stickers on the server. If it already exists, we only update the metadata instead of uploading a duplicate.
*/
async function upload2(guild,pack=undefined){
	return new Promise(async function(resolve,reject){
	var res = [];
	try {
		var res = await prep(pack);
	} catch(err) {
		resolve(false);
	}
	if (res==undefined){resolve(false);}
	for (const sticker of res) {
		var dup=false;
		for (const gs of guild.stickers){
			const gss = gs[1];
			if (gss.description == sticker.description){
				if (sticker.name != gss.name || sticker.tags != gss.tags){
					gs[1].edit({name: sticker.name,description: sticker.description,tags: sticker.tags});
				}
				dup=true;
				break;
			}
		}
		if (dup){continue;}
		try {
			const s = await guild.createSticker(sticker);
		} catch (err){
			resolve(false);
		}
	}
	resolve(true);
	});
}

//iterate through ALL stickers in the guild and delete them all. If we are going too fast, back off and retry.
async function wipe(guild) {
	const gs = guild.stickers;
        var retry = [];
        retry.stickers = [];
	console.dir(retry.stickers);
	for (const s of gs){
		const id = s[1].id
		await s[1].delete().catch(function(err){
			console.log(err.retryAfter);
			setTimeout(err.retryAfter*2);
			retry.stickers.push(s);
		});
	}
	if (retry.stickers.length > 0){
		await wipe(retry);
	}
}

//
//handle chat messages
//

//handle uploading stickers to the server using the !sync command
client.on(Events.MessageCreate, async (message) => {
	if (!message.guildId || message.content.split(' ')[0]!=='!sync') return;
	const guild = await message.resolveGuild();
	if (!guild) return;
	var pack = message.content.split(' ');
	if (pack[1]!=undefined){
		await message.reply('Syncing pack: '+pack[1]);
		const status = await upload2(guild,pack[1]);
		if (status == true){await message.reply('Stickers uploaded!');} else {await message.reply('Something went wrong.');}
	} else {
		await message.reply('Syncing all stickers');
		const status = await upload2(guild);
		if (status == true){await message.reply('Stickers uploaded!');} else {await message.reply('Something went wrong.');}
	}
});

//list all sticker packs available on the server
client.on(Events.MessageCreate, async (message) => {
	if (!message.guildId || message.content !== '!list') return;
	const guild = await message.resolveGuild();
	if (!guild) return;
	var str = ""
	const packs = await getDirs(sp);
	for (const p of packs){str+=p+'\n';}
	await message.reply('Here are the available sticker packs:\n'+str);
});

//wipe ALL stickers from the guild
client.on(Events.MessageCreate, async (message) => {
	if (!message.guildId || message.content !== '!wipe') return;
	const guild = await message.resolveGuild();
	if (!guild) return;
	await message.reply('Deleting all stickers');
	await wipe(guild);
});

//
// webserver
//

const app = express();

//change this port if desired
const port = 8080;

app.use(express.static('public'));

app.get("/", (req, res) => {
  res.sendFile('public/index.html', {root: __firname})
});

app.listen(port, () => {
  console.log(`Server listening on ${port}`)
})

//websockets
var wsclients = {};

//on connection, generate a new UID and send it to the new client. When a new message is received, pass it to the message handler. On close, prune old connections.
wss.on('connection', (s) => {
	const id = uid.uid(16);
	wsclients[id] = {active: true, heartbeat: Date.now(),socket: s};
	s.send(gcmd("init",{"uid":id}));

	s.on('message', (m) =>{
		var res = undefined;
		if (m==undefined){return;}
		try{
			const tmp = JSON.parse(m);
		} catch(err){
			console.log(err);
			return;
		}
		var d = JSON.parse(m);
		if (d!=undefined && wsclients[d.args.uid]!=undefined){
			res = handle(d.action,d.args);
		}
		if (res!=undefined){s.send(res);}
	});

	s.on('close', () => {
		pruneConnections();
	});
});

//handle messages from the client. The client should always provide a json string following following {action:"action",args:{}}.
function handle(action,args){
	//console.log("action");
	switch(action){
		case "heartbeat": return heartbeat(args); //respond to a client heartbeat
		case "auth": return authenticate(args); //try to authenticate the client
		case "getPacks": //respond to the client with a list of sticker packs if they are authenticated. We also send the first image of each sticker pack as well.
			if (wsclients[args.uid].authkey==args.auth){
				getDirs(sp).then(function(res){
					//console.log(res);
					sendIcons(res,args.uid,1);
					wsclients[args.uid].socket.send(gcmd("packs",res));
					return;
				});
			}
			break;
		case "getIcons": //respond to the client with all stickers from a specified pack if they are authenticated.
			if (wsclients[args.uid].authkey==args.auth){
				sendIcons(args.pack,args.uid,0);
			}
			break;
		case "writeMap": //receive updated sticker pack index map and write it to the server.
			if (wsclients[args.uid].authkey==args.auth){
				//console.log(args.arr);
				writeMap("./stickers/"+args.pack,args.arr);
			}
		default: return undefined;
	}
}

function heartbeat(args){
	if (wsclients[args.uid]!=undefined){
		wsclients[args.uid].heartbeat = Date.now();
		return gcmd("heartbeat",{"time":Date.now()});
	}
}

//handle authentication. This is likely not secure, but we generate a hash from the clients uid and supplied key (if it matches ours) and use that as the authentication token. This is sent back to the client for future requests.
function authenticate(args){
	//console.log(args);
	if (args.key==undefined){return gcmd("auth",{"auth":""});}
	if (args.key==authkey&&wsclients[args.uid]!=undefined){
		const hash = crypto.createHash('md5').update(args.key+args.uid).digest('hex')
		wsclients[args.uid].authkey = hash;
		return gcmd("auth",{"auth":hash});
	}
}

//generate a list of sticker objects for the desired pack and send it to the client. If depth is not specified, we return only the first sticker in the pack.
function sendIcons(d,id,depth=0){
	for (const i in d){
		prep(d[i],depth).then(function(data){
			for (const icon in data){
				//console.log(d[i]);
				wsclients[id].socket.send(gcmd("icon",{"pack":d[i],"sticker":data[icon]}));
			}
		});
	}
}

//every 60 seconds we check for stale connections. Active clients will send heartbeats every 30 seconds.
setInterval(function(){pruneConnections();},60000);
function pruneConnections(){
	for (const i in wsclients){
		if ((wsclients[i].heartbeat - Date.now())<-60000){
			//console.log("deleting stale connection: "+i);
			delete wsclients[i];
		}
	}
}

//helper function to generate json strings to send back to the client.
function gcmd(code,data){
	try {
		return JSON.stringify({"code":code,"data":data});
	} catch(err){
		return "{}";
	}
}
