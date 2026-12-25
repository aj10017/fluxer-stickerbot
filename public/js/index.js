

var ws;
var heartbeat = Date.now();
var uid;

var authkey = "";
var authenticated = false;
var packs = {};
var states = {};
var pages = {};
var store = {};
store.editing = {};
states.current = {};

window.onload = function(){
	//open a websocket connection to the server.
	ws = new WebSocket("ws://" + window.location.hostname + ":" + 8081 + "");
	ws.onopen = function(){
		beat();
	}

	//handle websocket messages from the server.
	ws.onmessage = function(event){
		var d;
		try{
			d = JSON.parse(event.data);
		} catch (err){
			console.log(event);
			console.log(err);
			return;
		}

		//listen for and handle response codes. 
		//Responses from the server should contain a json string following {code:"code",data:{}}.
		switch(d.code){
			case "heartbeat":
				//server responds with the current time. Heartbeats are sent every 30 seconds, the session expires if nothing is sent for 60 seconds.
				heartbeat = d.data.time;
				break;
			case "init":
				//server responds with a uid we can use for future requests.
				uid = d.data.uid;
				break;
			case "auth":
				//server responds with either an authentication code, or nothing if the supplied code did not work. The code is used for future requests requiring authentication.
				authkey=d.data.auth;
				if (authkey.length>0){
					authenticated=true;
					//empties the window and requests a list of sticker packs from the server.
					document.getElementById("frame").innerHTML="";
					getPacks();
				}
				break;
			case "packs":
				//server responds with the available sticker packs, and then we load the home page.
				packs=d.data;
				pages.home();
				break;
			case "icon":
				//server responds with a sticker, update the corrosponding image element in the window.
				updateIcon(d.data);
				break;
		}
	};
};

//send a heartbeat request to the server.
function beat(){
	if (ws==undefined){console.log("websocket not connected yet");return;}
	ws.send(gcmd("heartbeat",{"uid":uid}));
}
setInterval(function(){beat();},30000);

//send an authentication request to the server using the supplied key and uid.
function auth(){
	var key = document.getElementById("key").value;
	ws.send(gcmd("auth",{"key":key,"uid":uid}));
}

//helper function to generate json requests to send to the server.
function gcmd(act,arg){
	try {
		return JSON.stringify({"action":act,"args":arg});
	} catch(err){
		console.log(err);
		return "{}";
	}
}

//send a request to the server to get the available sticker packs.
function getPacks(){
	if(!authenticated){return;}
	ws.send(gcmd("getPacks",{"uid":uid,"auth":authkey}));
}

/*
update the image specified with data from the server. If no image element exists, create it. Update the current window state with the new data.

This function has some strange but intended behavior. On the home page, our images are created with specific ID's that will match data.pack when generated.
This lets us set the images on the page while waiting for them to still stream from the server, after the html for the page has already been generated.
In this case, states.update is called while passing the data to it, but nothing will happen, as the home page has no states.onUpdate function defined.

When editing a sticker pack, we actually do not care about setting the ID on the image, since the image will not render until appended to an existing html object.
We cannot append to an html object here, because it has not been generated yet. Instead, we call states.update and pass the data to it, including the img element.
pages.editPack sets states.onUpdate when it is called, so it can accept the passed data and append the image to its generated html.
*/
function updateIcon(data){
	var img = document.getElementById(data.pack);
	if (img == undefined){
		img = document.createElement("img");
	}
	img.setAttribute("src","data:image/png;base64,"+data.sticker.image);
	data.img = img;
	states.update(data);
}

//switch the state to the home page. Iterate through the list of sticker packs, and generate html elements to display in the window.
pages.home = function(){
	var div = document.getElementById("frame");
	states.switch("home");
	div.innerHTML="<h1>Stickerbot - Signed In</h1>\n<a>Select a sticker pack to edit</a>";
	for (p in packs){
		var con = document.createElement("div");
		var pt = document.createElement("p");
		var button = document.createElement("button");
		var image = document.createElement("img");
		pt.innerHTML = packs[p];
		pt.style = "align-self: center;"
		image.style = "width: 25%; align-self: center; padding: 5px;"
		image.id = packs[p];
		button.innerHTML = "Select";
		button.style = "height: 50%; align-self: center;margin: 5px;";
		button.setAttribute("onClick","pages.editPack(packs["+p+"])");
		con.style = "display: flex; flex-direction: row; width: 400px;justify-content: space-between; background-color: grey; margin: 20px;"
		con.append(image,pt,button);
		div.append(con);
	}
}

//switch states to the selected sticker pack page. Generate the header, back, and submit buttons.
//Set an onUpdate function to allow waiting for images to stream from the server. Generate divs whenever we receive a new one.
pages.editPack = function(pack){
	var div = document.getElementById("frame");
	states.switch(pack);
	if (states[states.current.state].length == 0){
		store.editing[pack] = [];
		div.innerHTML="<h1>Stickerbot - Signed In</h1>\n<a>Editing "+pack+"</a><br>";
		var back = document.createElement("button");
		var submit = document.createElement("button");
		back.innerHTML = "Back";
		back.setAttribute("onClick","states.update();states.switch(\"home\")");
		submit.innerHTML = "Submit";
		submit.setAttribute("onClick","pages.editSubmit(\""+pack+"\")");
		div.append(back);
		div.append(submit);
		div.innerHTML += "<br>"
		ws.send(gcmd("getIcons",{"pack":[pack],"uid":uid,"auth":authkey}));
	} else {
		//div.innerHTML = states[states.current.state];
	}
	states.onUpdate = function(data){
		data.img.style = "width: 128px; height: 128px;"
		con = document.createElement("div");
		icon = document.createElement("div");
		p = document.createElement("p");
		i = document.createElement("input");
		i.setAttribute("type","text");
		con.style = "display: flex; flex-direction: row; width: 400px; justify-content: space-between; background-color: grey; margin: 20px;"
		icon.style = "display: flex; flex-direction: column; width: 200px; margin: 5px;"
		p.innerHTML = data.sticker.index + ": " + data.sticker.description;
		if (data.sticker.name.split('-')[0]==pack){
			i.setAttribute("placeholder",data.sticker.name);
		} else {
			i.setAttribute("value",data.sticker.name);
		}
		i.id = data.sticker.description;
		store.editing[pack].push(data.sticker.description);
		icon.append(p,i);
		con.append(data.img,icon);
		div.append(con);
		states.update();
	}
}

//called from a button event on the sticker editing page. Generate a json map of the editing sticker metadata (index, and name) and write it to the server.
//Afterwards, go back to the home page and clear the current sticker state. This lets us pull the updated data from the server.
pages.editSubmit = function(pack){
		var map = {}
		//console.log("writing map");
		for (var i in store[pack].editing){
			var ii = Number(i)+1;
			var e = document.getElementById(store.editing[pack][i]);
			//console.log(ii);
			map[ii] = e.value;
		}
		ws.send(gcmd("writeMap",{"pack":pack,"arr":map,"uid":uid,"auth":authkey}));
		states.switch("home");
		states[pack]="";
}

//handle saving states between pages. This prevents us from having to regenerate html code and request the same images from the server repeatedly.
states.switch = function (state){
	var div = document.getElementById("frame");
	states[states.current.state] = states.current.html;
	if (states[state] == undefined){
		states.current.html = "";
		states.current.state = state;
		states[state] = "";
	} else {
		states.current.state = state;
		states.current.html = states[state];
	}
	div.innerHTML = states[state];
	states.onUpdate = undefined;
	states.update();
}

//update the current state with the window content. If there is an onUpdate function defined in the current state, call it with the supplied arguments.
states.update = function(args=undefined){
	var div = document.getElementById("frame");
	states.current.html = div.innerHTML;
	if (args != undefined && states.onUpdate != undefined){
		states.onUpdate(args);
	}
}