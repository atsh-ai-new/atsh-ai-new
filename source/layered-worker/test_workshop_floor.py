import unittest
from PIL import Image, ImageDraw
from render import contact_shadows, draw_contacts, WORKSHOP_WIDE_ID

class WorkshopFloorTest(unittest.TestCase):
    def setUp(self):
        self.size=(640,360)
        self.plate={"artwork":{"id":WORKSHOP_WIDE_ID,"mode":"background"}}
        self.pose=Image.new("RGBA",(220,350))
        ImageDraw.Draw(self.pose).rectangle((40,20,180,339),fill=(255,90,10,255))
        self.actors=[({"characterId":"nour","position":"center-left","action":"stand","gesture":"idle"},{"stand":self.pose},{})]

    def test_contacts_do_not_leak_to_other_sets_or_closeups(self):
        self.assertEqual(contact_shadows(self.size,{"camera":"wide"},{},self.actors,{}),[])
        self.assertEqual(contact_shadows(self.size,{"camera":"medium"},self.plate,self.actors,{}),[])
        self.assertEqual(contact_shadows((360,640),{"camera":"wide"},self.plate,self.actors,{}),[])

    def test_shadow_below_actual_standing_foot_is_stable(self):
        contacts=contact_shadows(self.size,{"camera":"wide"},self.plate,self.actors,{})
        self.assertEqual(len(contacts),1)
        a=Image.new("RGBA",self.size);b=a.copy()
        draw_contacts(a,contacts,.1);draw_contacts(b,contacts,1.3)
        self.assertEqual(a.tobytes(),b.tobytes())
        box=a.getchannel("A").getbbox()
        self.assertTrue(302<box[1]<=box[3]<318,box)
        self.assertTrue(box[0]<round(.38*640)<box[2],box)

    def test_rigged_speech_hold_has_contacts_but_other_gestures_do_not(self):
        placement={**self.actors[0][0],"gesture":"explain"}
        rig={"left-leg":(self.pose,.3,.5)}
        cast=[(placement,{"stand":self.pose},rig)]
        def count(camera,actors,planted):
            return len(contact_shadows(self.size,{"camera":camera},self.plate,actors,{},planted))
        self.assertEqual(count("wide",cast,{"nour"}),1)
        self.assertEqual(count("wide",cast,set()),0)
        self.assertEqual(count("medium",cast,{"nour"}),0)
        self.assertEqual(count("wide",[(placement,{"stand":self.pose},{})],{"nour"}),0)
        self.assertEqual(count("wide",[({**placement,"action":"walk"},{"stand":self.pose},rig)],{"nour"}),0)
